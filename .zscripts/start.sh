#!/bin/sh

set -e

# 获取脚本所在目录
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
BUILD_DIR="$SCRIPT_DIR"

# 存储所有子进程的 PID
pids=""

# 清理函数：优雅关闭所有服务
cleanup() {
    echo ""
    echo "🛑 正在关闭所有服务..."

    # Orchard 由 supervisor 后台拉起，主脚本 pid 列表里没有它；
    # 通过 pidfile 精确关闭，避免容器停止后 .NET 残留。
    if [ -f "./orchard.pid" ]; then
        ORCHARD_CHILD=$(cat ./orchard.pid 2>/dev/null)
        if [ -n "$ORCHARD_CHILD" ] && kill -0 "$ORCHARD_CHILD" 2>/dev/null; then
            echo "   关闭 Orchard 子进程 $ORCHARD_CHILD..."
            kill -TERM "$ORCHARD_CHILD" 2>/dev/null
        fi
        rm -f ./orchard.pid
    fi

    # 发送 SIGTERM 信号给所有子进程
    for pid in $pids; do
        if kill -0 "$pid" 2>/dev/null; then
            service_name=$(ps -p "$pid" -o comm= 2>/dev/null || echo "unknown")
            echo "   关闭进程 $pid ($service_name)..."
            kill -TERM "$pid" 2>/dev/null
        fi
    done

    # 等待所有进程退出（最多等待 5 秒）
    sleep 1
    for pid in $pids; do
        if kill -0 "$pid" 2>/dev/null; then
            # 如果还在运行，等待最多 4 秒
            timeout=4
            while [ $timeout -gt 0 ] && kill -0 "$pid" 2>/dev/null; do
                sleep 1
                timeout=$((timeout - 1))
            done
            # 如果仍然在运行，强制关闭
            if kill -0 "$pid" 2>/dev/null; then
                echo "   强制关闭进程 $pid..."
                kill -KILL "$pid" 2>/dev/null
            fi
        fi
    done

    echo "✅ 所有服务已关闭"
    exit 0
}

# 平台用 SIGTERM 停止部署实例；没有 trap 的话后台子进程会被孤儿化
trap cleanup TERM INT

echo "🚀 开始启动所有服务..."
echo ""

# 切换到构建目录
cd "$BUILD_DIR" || exit 1

ls -lah

# ---------------------------------------------------------------------------
# 打包平台环境变量：构建脚本把工作区 gitignored .env 复制为包内 .env.production
# （ Banafsheh__Sms__* 等）。密钥只随部署包上宿主机、永不进 git 仓库。
# 这里逐行加载，且【不覆盖】部署平台已显式设置的同名变量（平台 env 优先）。
# ---------------------------------------------------------------------------
if [ -f "./.env.production" ]; then
    echo "🔐 加载包内 .env.production（平台环境变量；已显式设置的同名变量不覆盖）..."
    while IFS='=' read -r env_key env_val; do
        case "$env_key" in ''|\#*|*[!A-Za-z0-9_]*) continue ;; esac
        env_val="${env_val%\"}"; env_val="${env_val#\"}"
        env_val="${env_val%\'}"; env_val="${env_val#\'}"
        if [ -z "$(eval "printf '%s' \"\${$env_key+x}\"")" ]; then
            export "$env_key=$env_val"
        fi
    done < ./.env.production
fi

DEFAULT_PACKAGED_DB_PATH="/app/db/custom.db"
DEFAULT_PACKAGED_DATABASE_URL="file:$DEFAULT_PACKAGED_DB_PATH"

# ---------------------------------------------------------------------------
# 启动顺序关键改动：Caddy 最先启动。
# 平台在部署机上以 120s 硬超时轮询 :81（FC 412，超时即判部署失败）。旧版把
# Caddy 放在最后（Next / mini-services / Orchard 全部初始化完才 exec caddy），
# 任何一个环节慢半拍都会把 :81 推向超时窗口边缘；若某个前置服务启动失败，
# set -e 直接退出，Caddy 永远起不来 → 必然部署失败。
# 现在网关是第一个起来的进程：:81 在 1 秒内即可应答，后端服务在网关已就绪的
# 前提下从容冷启动（健康检查打到的根路径走 Next，Orchard 未就绪只影响后端
# 路由 502，不影响健康检查通过）。
# ---------------------------------------------------------------------------
if command -v caddy >/dev/null 2>&1 && [ -f "./Caddyfile" ]; then
    echo "🚀 启动 Caddy 网关（最先启动，:81 立即可用）..."
    caddy run --config Caddyfile --adapter caddyfile &
    CADDY_PID=$!
    pids="$CADDY_PID"
    sleep 1
    if kill -0 "$CADDY_PID" 2>/dev/null; then
        echo "✅ Caddy 已启动 (PID: $CADDY_PID, listen :81) [$(date '+%H:%M:%S')]"
    else
        echo "❌ Caddy 启动失败（部署健康检查将无法通过），终止"
        exit 1
    fi
else
    echo "❌ 缺少 caddy 可执行文件或 Caddyfile——平台无从做健康检查，终止"
    exit 1
fi

# Python 依赖在构建阶段安装进部署产物，不复用 Sandbox 的 /home/z/.venv。
# Next.js 及其启动的子进程都会继承这组路径。
if [ -d "/app/python-runtime/site-packages" ]; then
    export PYTHONPATH="/app/python-runtime/site-packages:/app/next-service-dist${PYTHONPATH:+:$PYTHONPATH}"
    export PATH="/app/python-runtime/site-packages/bin:$PATH"
    export PYTHONDONTWRITEBYTECODE=1
    export PYTHONUNBUFFERED=1
    echo "🐍 已启用部署包内 Python runtime: $(python --version 2>&1)"
fi

# 启动 Next.js 服务器
if [ -f "./next-service-dist/server.js" ]; then
    echo "🚀 启动 Next.js 服务器... [$(date '+%H:%M:%S')]"
    cd next-service-dist/ || exit 1

    # 设置环境变量
    export NODE_ENV=production
    export PORT="${PORT:-3000}"
    export HOSTNAME="${HOSTNAME:-0.0.0.0}"
    export DATABASE_URL="${DATABASE_URL:-$DEFAULT_PACKAGED_DATABASE_URL}"

    if [ "$DATABASE_URL" = "$DEFAULT_PACKAGED_DATABASE_URL" ]; then
        if [ ! -f "$DEFAULT_PACKAGED_DB_PATH" ]; then
            echo "❌ 未找到打包后的数据库文件 $DEFAULT_PACKAGED_DB_PATH"
            echo "   为避免生产环境启动到空数据库，启动已终止"
            exit 1
        fi

        echo "🗄️  当前使用打包数据库: $DEFAULT_PACKAGED_DB_PATH"
    else
        echo "🗄️  当前使用外部指定数据库: $DATABASE_URL"
    fi

    # 后台启动 Next.js
    bun server.js &
    NEXT_PID=$!
    pids="$pids $NEXT_PID"

    # 等待一小段时间检查进程是否成功启动
    sleep 1
    if ! kill -0 "$NEXT_PID" 2>/dev/null; then
        echo "❌ Next.js 服务器启动失败"
        exit 1
    else
        echo "✅ Next.js 服务器已启动 (PID: $NEXT_PID, Port: $PORT)"
    fi

    cd ../
else
    echo "⚠️  未找到 Next.js 服务器文件: ./next-service-dist/server.js"
fi

# 启动 mini-services
if [ -f "./mini-services-start.sh" ]; then
    echo "🚀 启动 mini-services..."

    # 运行启动脚本（从根目录运行，脚本内部会处理 mini-services-dist 目录）
    sh ./mini-services-start.sh &
    MINI_PID=$!
    pids="$pids $MINI_PID"

    # 等待一小段时间检查进程是否成功启动
    sleep 1
    if ! kill -0 "$MINI_PID" 2>/dev/null; then
        echo "⚠️  mini-services 可能启动失败，但继续运行..."
    else
        echo "✅ mini-services 已启动 (PID: $MINI_PID)"
    fi
elif [ -d "./mini-services-dist" ]; then
    echo "⚠️  未找到 mini-services 启动脚本，但目录存在"
else
    echo "ℹ️  mini-services 目录不存在，跳过"
fi

# 启动 Orchard Core 后端（自带 .NET 运行时，端口 3005，PathBase=/orchard）。
# Caddyfile 把 /orchard/* 反代到 localhost:3005；缺失时后端路径为 502。
#
# 部署加固（针对线上“前端正常但 /api/* 与 /orchard/* 全部 502”的事故）：
#  1. 后台常驻 supervisor 循环——启动时内存暂时不足不再直接放弃（Next 冷启动
#     抢占内存的场景），而是等待内存回落后再拉起；
#  2. Orchard 进程若中途被 OOM kill 或崩溃，supervisor 自动重启（最多 5 次），
#     不再出现“上线时活着、几分钟后永久 502”；
#  3. 内存上限保险丝：DOTNET_gcServer=0（工作站 GC，小实例内存占用骤降）+
#     DOTNET_GCHeapHardLimit=512MB——宁可 Orchard 自身请求报错，也不让 .NET
#     把整个容器（连同 Next/Caddy）拖死。
if [ -f "./orchard-service-dist/Banafsheh.Web.dll" ]; then
    echo "🚀 启动 Orchard Core 后端 supervisor... [$(date '+%H:%M:%S')]"
    # ---------------------------------------------------------------------------
    # Launcher resolution（部署加固）:
    #   - legacy 布局:  orchard-service-dist/dotnet-runtime/dotnet（框架运行时目录）
    #   - 当前布局:     self-contained 发布 — 原生 apphost ./Banafsheh.Web 内嵌
    #     hostfxr，直接加载同目录的 libcoreclr.so，不再存在 dotnet-runtime/ 目录。
    #     旧脚本硬编码 ./dotnet-runtime/dotnet，部署机上 "not found" → 后端永不
    #     启动 → /orchard/* 永久 502（线上 API 全挂的直接原因）。两种布局都能启动。
    # ---------------------------------------------------------------------------
    ORCHARD_LAUNCHER=""
    if [ -x "./orchard-service-dist/dotnet-runtime/dotnet" ]; then
        ORCHARD_LAUNCHER="./dotnet-runtime/dotnet Banafsheh.Web.dll"
    elif [ -f "./orchard-service-dist/Banafsheh.Web" ]; then
        chmod +x ./orchard-service-dist/Banafsheh.Web 2>/dev/null || true
        ORCHARD_LAUNCHER="./Banafsheh.Web"
    else
        echo "❌ [orchard] 包内没有可用的启动器（dotnet-runtime/dotnet 或 self-contained apphost）——/orchard/* 将 502"
    fi

    (
        # supervisor 子 shell 收到平台的 SIGTERM 时直接退出，不再重启子进程
        trap 'exit 0' TERM INT

        ORCHARD_ATTEMPTS=0
        while [ "$ORCHARD_ATTEMPTS" -lt 5 ]; do
            mem_avail_kb=$(awk '/^MemAvailable:/{print $2}' /proc/meminfo 2>/dev/null)
            if [ -n "$mem_avail_kb" ] && [ "$mem_avail_kb" -lt 700000 ]; then
                echo "⏳ [orchard-supervisor] 可用内存不足（${mem_avail_kb}KB < 700MB），20s 后重试..."
                sleep 20
                continue
            fi

            ORCHARD_ATTEMPTS=$((ORCHARD_ATTEMPTS + 1))
            echo "🚀 [orchard-supervisor] 启动 Orchard（第 $ORCHARD_ATTEMPTS/5 次） [$(date '+%H:%M:%S')]"

            cd orchard-service-dist/ || exit 0
            export ASPNETCORE_URLS="http://127.0.0.1:3005"
            export ASPNETCORE_ENVIRONMENT=Production
            export DOTNET_ENVIRONMENT=Production
            export DOTNET_gcServer=0
            export DOTNET_GCHeapHardLimit=0x20000000

            # 生产强制项（Phase 14）：JWT 签名密钥必须来自环境变量。缺失时后端
            # 会拒绝启动（BanafshehJwtOptions 生产守卫），这里提前给出可读诊断。
            if [ -z "${Banafsheh__Jwt__SigningKey:-}" ]; then
                echo "⛔ [orchard] Banafsheh__Jwt__SigningKey 未设置——后端将拒绝启动。" \
                     "JWT 绝不允许使用公开的开发签名密钥。请在部署平台环境变量中设置它。"
            fi

            if [ -z "$ORCHARD_LAUNCHER" ]; then
                echo "❌ [orchard-supervisor] 无可用启动器，放弃启动（/orchard/* 将保持 502）"
                exit 0
            fi

            $ORCHARD_LAUNCHER > ../orchard.log 2>&1 &
            ORCHARD_CHILD=$!
            echo "$ORCHARD_CHILD" > ../orchard.pid
            echo "✅ [orchard-supervisor] Orchard 已启动 (PID: $ORCHARD_CHILD, Port: 3005)"
            cd .. || exit 0

            # 首个请求会触发 AutoSetup（SQLite + Banafsheh.Setup recipe）。
            # 主动预热一次，避免首个访客承担 30-60s 的建站等待。
            ( sleep 8; bun -e "fetch('http://127.0.0.1:3005/orchard/').then(r=>console.log('orchard warmup:',r.status)).catch(e=>console.log('orchard warmup skipped'))" >/dev/null 2>&1 ) &

            wait "$ORCHARD_CHILD"
            ORCHARD_EXIT=$?
            if [ "$ORCHARD_ATTEMPTS" -lt 5 ]; then
                echo "⚠️  [orchard-supervisor] Orchard 进程退出（code=$ORCHARD_EXIT，详见 /app/orchard.log），15s 后重启"
                sleep 15
            else
                echo "❌ [orchard-supervisor] Orchard 已连续失败 5 次，停止重启（/orchard/* 将保持 502）"
            fi
        done
    ) &
    ORCHARD_SUP_PID=$!
    pids="$pids $ORCHARD_SUP_PID"
    sleep 1
    if kill -0 "$ORCHARD_SUP_PID" 2>/dev/null; then
        echo "✅ Orchard supervisor 已启动 (PID: $ORCHARD_SUP_PID)"
    else
        echo "⚠️  Orchard supervisor 启动失败（详见 /app/orchard.log），/orchard/* 将返回 502"
    fi
else
    echo "ℹ️  未包含 Orchard Core 后端（orchard-service-dist 缺失），跳过"
fi

echo ""
echo "🎉 所有服务已启动！Caddy 作为常驻主进程（脚本 wait 之，保活整个容器）"
echo ""

# 主进程等待 Caddy；平台发送 SIGTERM 时由 cleanup trap 优雅收尾
wait "$CADDY_PID"
