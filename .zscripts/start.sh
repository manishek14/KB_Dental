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
# 内存守卫：小规格实例上 .NET 运行时可能触发 OOM，把整个容器（连同 Next/Caddy）
# 一起拖死 → 平台健康检查失败 → "deploy failed" 页。可用内存不足时跳过 Orchard，
# 保住站点主体（Next + Caddy），/orchard/* 降级为 502。
ORCHARD_MEM_OK=0
if [ -r /proc/meminfo ]; then
    mem_avail_kb=$(awk '/^MemAvailable:/{print $2}' /proc/meminfo 2>/dev/null)
    if [ -n "$mem_avail_kb" ] && [ "$mem_avail_kb" -ge 700000 ]; then
        ORCHARD_MEM_OK=1
    fi
else
    # 读不到内存信息时按有内存处理，保持原有行为
    ORCHARD_MEM_OK=1
fi

if [ "$ORCHARD_MEM_OK" != "1" ]; then
    echo "⚠️  可用内存不足（<700MB），跳过 Orchard Core 后端以保住站点主体；/orchard/* 将返回 502"
elif [ -f "./orchard-service-dist/Banafsheh.Web.dll" ]; then
    echo "🚀 启动 Orchard Core 后端... [$(date '+%H:%M:%S')]"
    chmod +x ./orchard-service-dist/dotnet-runtime/dotnet 2>/dev/null || true

    cd orchard-service-dist/ || exit 1
    export ASPNETCORE_URLS="http://127.0.0.1:3005"
    export ASPNETCORE_ENVIRONMENT=Production
    export DOTNET_ENVIRONMENT=Production

    ./dotnet-runtime/dotnet Banafsheh.Web.dll > ../orchard.log 2>&1 &
    ORCHARD_PID=$!
    pids="$pids $ORCHARD_PID"

    sleep 1
    if kill -0 "$ORCHARD_PID" 2>/dev/null; then
        echo "✅ Orchard Core 已启动 (PID: $ORCHARD_PID, Port: 3005)"
        # 首个请求会触发 AutoSetup（SQLite + Banafsheh.Setup recipe）。
        # 部署启动后主动预热一次，避免首个访客承担 30-60s 的建站等待。
        # curl 在部署宿主机上不保证存在，bun 一定存在。
        ( sleep 8; bun -e "fetch('http://127.0.0.1:3005/orchard/').then(r=>console.log('orchard warmup:',r.status)).catch(e=>console.log('orchard warmup skipped'))" >/dev/null 2>&1 ) &
    else
        echo "⚠️  Orchard Core 启动失败（详见 /app/orchard.log），/orchard/* 将返回 502"
    fi
    cd ../
else
    echo "ℹ️  未包含 Orchard Core 后端（orchard-service-dist 缺失），跳过"
fi

echo ""
echo "🎉 所有服务已启动！Caddy 作为常驻主进程（脚本 wait 之，保活整个容器）"
echo ""

# 主进程等待 Caddy；平台发送 SIGTERM 时由 cleanup trap 优雅收尾
wait "$CADDY_PID"
