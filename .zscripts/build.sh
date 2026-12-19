#!/bin/bash

# 将 stderr 重定向到 stdout，避免 execute_command 因为 stderr 输出而报错
exec 2>&1

set -e

# 获取脚本所在目录（.zscripts 目录，即 workspace-agent/.zscripts）
# 使用 $0 获取脚本路径（兼容 sh 和 bash）
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

# Next.js 项目路径
NEXTJS_PROJECT_DIR="/home/z/my-project"

# 检查 Next.js 项目目录是否存在
if [ ! -d "$NEXTJS_PROJECT_DIR" ]; then
    echo "❌ 错误: Next.js 项目目录不存在: $NEXTJS_PROJECT_DIR"
    exit 1
fi

echo "🚀 开始构建 Next.js 应用和 mini-services..."
echo "📁 Next.js 项目路径: $NEXTJS_PROJECT_DIR"

# 切换到 Next.js 项目目录
cd "$NEXTJS_PROJECT_DIR" || exit 1

# 设置环境变量
export NEXT_TELEMETRY_DISABLED=1

# ---------------------------------------------------------------------------
# BUILD_ID 守卫：打包路径 /tmp/build_fullstack_$BUILD_ID.tar.gz 由平台用同一
# BUILD_ID 取走。若平台调用本脚本时漏传 BUILD_ID，目录会退化成
# /tmp/build_fullstack_（无后缀）→ 平台按自己的 ID 取包 → 取不到 → publish
# 失败。这里兜底生成一个，并显式打印最终包路径，保证"取包路径"永远可预测。
# ---------------------------------------------------------------------------
if [ -z "${BUILD_ID:-}" ]; then
    BUILD_ID="$(date +%s)"
    export BUILD_ID
    echo "⚠️  环境变量 BUILD_ID 未设置，已自动生成: $BUILD_ID"
fi

BUILD_DIR="/tmp/build_fullstack_$BUILD_ID"
echo "📁 清理并创建构建目录: $BUILD_DIR"
# ---------------------------------------------------------------------------
# 磁盘泄漏根治：构建失败时脚本中途退出，走不到末尾的清理逻辑，而 BUILD_ID
# 每次构建都不同 → 每次失败的部署都会永久残留一个 ~400MB 的构建目录。
# 反复 Publish 后磁盘被吃满 → bun install NoSpaceLeft → 后续所有部署必然
# 失败（这正是"部署反复失败"的根因）。构建前先清场所有历史残留。
# ---------------------------------------------------------------------------
rm -rf /tmp/build_fullstack_* 2>/dev/null || true
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR"

# 安装依赖。
# 平台构建是一次性的，任何瞬时失败（网络抖动、内存压力、并发磁盘争用）都会让
# BUILD_DIR 只剩一个空目录、部署直接判死（线上出现过 09:06 空目录案例）。
# 因此对 install/build 加有限次重试；注意 set -e 下 if 条件内的失败不会中断脚本。
echo "📦 安装依赖..."
install_ok=0
for attempt in 1 2 3; do
    if bun install; then
        install_ok=1
        break
    fi
    echo "⚠️  bun install 第 $attempt 次失败，${attempt}/3，稍后重试..."
    sleep 3
done
if [ "$install_ok" != "1" ]; then
    echo "❌ bun install 连续 3 次失败，终止构建"
    exit 1
fi

# 构建 Next.js 应用（同样允许一次重试，避免偶发抖动直接判死）
# 生成 Prisma Client：schema 与 node_modules 里的已生成客户端可能不同步
# （bun install 只按 lockfile 装包，不会跑 prisma generate）。历史上客户端
# 落后 schema（缺 isFeatured 列）直接把 next build 卡死 → 部署失败。
# Docker 构建里本来就有这一步，平台构建同样需要。
echo "🧬 生成 Prisma Client（对齐 schema）..."
bun run db:generate || echo "⚠️  prisma generate 失败，继续使用现有客户端"

# ---------------------------------------------------------------------------
# 内存守卫（发布构建 OOM 根因修复）：本沙箱 4 GB，常驻 Next dev(~1GB)、
# Orchard(~200MB) 会让 next build 的 RSS 超过剩余内存而被内核 OOM 杀掉
# （dmesg: "Out of memory: Killed process next-build (v16)"）→ 发布失败，
# 部署页显示 Failed。构建前停掉常驻服务腾内存，并放置构建锁让 supervisor
# 礼让；无论成败，退出时无条件恢复服务。锁 40 分钟自动过期，防止 build
# 被 SIGKILL 后服务永远起不来。
# ---------------------------------------------------------------------------
BUILD_LOCK="/tmp/banafsheh-build-lock"
mkdir -p "$BUILD_LOCK" 2>/dev/null || true
restore_services() {
    echo "♻️  恢复常驻服务（supervisor）..."
    rm -rf "$BUILD_LOCK" 2>/dev/null || true
    bash /home/z/my-project/scripts/supervise-services.sh >/dev/null 2>&1 || true
}
trap restore_services EXIT

echo "🧹 构建前释放内存：停止 Next dev / Orchard（构建结束自动恢复）..."
pkill -f "scripts/loop-next.sh" 2>/dev/null || true
pkill -f "scripts/loop-orchard.sh" 2>/dev/null || true
sleep 1
pkill -f "next dev" 2>/dev/null || true
pkill -f "next-server" 2>/dev/null || true
pkill -f "Banafsheh.Web" 2>/dev/null || true
# 验证端口确实关闭；未关闭则升级 SIGKILL（旧进程链可能持有 dev 锁导致
# 构建后 keepalive 无法重新绑定 —— 实测事故：next-server 侥幸存活）。
port_closed() { ! ss -tln 2>/dev/null | awk '{print $4}' | grep -E ":$1\$" | grep -q .; }
for i in 1 2 3 4 5 6 7 8; do
    if port_closed 3000 && port_closed 3005; then break; fi
    pkill -9 -f "next-server" 2>/dev/null || true
    pkill -9 -f "next dev" 2>/dev/null || true
    pkill -9 -f "Banafsheh.Web" 2>/dev/null || true
    sleep 1
done
port_closed 3000 && port_closed 3005 \
    && echo "✅ 3000/3005 已停止" \
    || echo "⚠️  3000/3005 未完全停止（继续构建，可能内存受限）"

echo "🔨 构建 Next.js 应用..."
# 构建堆上限：服务已停后可用内存约 2.5-3 GB；2 GB 上限促使 V8 提前 GC，
# 防止无上限堆扩张再次触发内核 OOM。
export NODE_OPTIONS="--max-old-space-size=2048"
build_ok=0
for attempt in 1 2; do
    if bun run build; then
        build_ok=1
        break
    fi
    echo "⚠️  next build 第 $attempt 次失败，重试..."
    sleep 3
done
if [ "$build_ok" != "1" ]; then
    echo "❌ next build 连续 2 次失败，终止构建"
    exit 1
fi

# 校验 standalone 服务端入口是否生成（部署成功率守卫）。
# Next 仅在 next.config 含 output:"standalone" 时产出 .next/standalone/server.js。
# 若用户/AI 编辑项目时改写或删除了该配置，bun run build 仍会成功（static 照常
# 产出、退出码 0），但 standalone 缺失——打出的包里没有 server.js，部署到 FC 后
# start.sh 找不到 next-service-dist/server.js → 不启动 Next → Caddy:81 反代空的
# 3000 → FC 健康检查 120s 超时失败（线上 warmup_412 / FunctionNotStarted 的主因）。
# 这里做一次自愈：仅在确实缺失时，给 next.config 补回 output:"standalone" 并重建。
# 正常项目（已生成 server.js）整段跳过，不读写任何用户文件。
if [ ! -f ".next/standalone/server.js" ]; then
    echo "⚠️  构建未产出 .next/standalone/server.js，开始自愈 next.config 的 output 配置..."
    NEXT_CONFIG_FILE="$(ls next.config.ts next.config.js next.config.mjs next.config.cjs 2>/dev/null | head -1)"

    if [ -z "$NEXT_CONFIG_FILE" ]; then
        echo "❌ 构建失败：未找到 next.config.*，无法生成 standalone 部署产物。"
        exit 1
    fi

    if grep -Eq "output\s*:\s*['\"]standalone['\"]" "$NEXT_CONFIG_FILE"; then
        # 已声明 standalone 却仍没产出 server.js，说明不是配置缺失（可能 build 真
        # 出错、自定义 distDir 等）。不臆改用户配置，直接失败并暴露原因。
        echo "❌ 构建失败：$NEXT_CONFIG_FILE 已含 output:\"standalone\"，但仍未生成 .next/standalone/server.js。"
        echo "   请检查上方构建日志中的报错或项目自定义的构建配置。"
        exit 1
    fi

    if grep -Eq "output\s*:\s*['\"]" "$NEXT_CONFIG_FILE"; then
        # 已显式声明了其它 output（如 "export" 静态导出 / "standalone" 之外的值）。
        # "export" 与本部署模型（standalone + 自定义 server）互斥——不能注入第二个
        # output 覆盖用户意图（JS 对象重复 key 后者生效，注入也无效）。明确失败。
        echo "❌ 构建失败：$NEXT_CONFIG_FILE 已声明非 standalone 的 output（如 \"export\" 静态导出），与当前部署模型不兼容。"
        echo "   当前部署需要 output:\"standalone\"。请改为 standalone，或确认该项目是否应走静态托管而非部署沙箱。"
        exit 1
    fi

    echo "🔧 检测到 $NEXT_CONFIG_FILE 缺少 output:\"standalone\"，自动注入后重新构建..."
    cp "$NEXT_CONFIG_FILE" "${NEXT_CONFIG_FILE}.zbak"
    # 在第一个配置对象字面量起始的 { 之后插入 output:"standalone"，
    # 覆盖脚手架常见写法：const nextConfig...= {  /  export default {  /  module.exports = {
    perl -0pi -e 's/((?:const\s+\w+[^=]*=|export\s+default|module\.exports\s*=)\s*\{)/$1\n  output: "standalone",/' "$NEXT_CONFIG_FILE"

    if ! grep -Eq "output\s*:\s*['\"]standalone['\"]" "$NEXT_CONFIG_FILE"; then
        echo "❌ 未能匹配到可注入的配置对象，next.config 写法非常规，需人工添加 output:\"standalone\"。"
        echo "   当前 $NEXT_CONFIG_FILE 内容："
        cat "$NEXT_CONFIG_FILE"
        mv "${NEXT_CONFIG_FILE}.zbak" "$NEXT_CONFIG_FILE"
        exit 1
    fi

    echo "🔨 已注入 output:\"standalone\"，重新构建..."
    bun run build

    if [ ! -f ".next/standalone/server.js" ]; then
        echo "❌ 注入 output:\"standalone\" 并重建后，仍未生成 .next/standalone/server.js。"
        exit 1
    fi
    echo "✅ 自愈成功：standalone 服务端入口已生成。"
fi

# 构建 mini-services
# 检查 Next.js 项目目录下是否有 mini-services 目录
if [ -d "$NEXTJS_PROJECT_DIR/mini-services" ]; then
    echo "🔨 构建 mini-services..."
    # 使用 workspace-agent 目录下的 mini-services 脚本
    sh "$SCRIPT_DIR/mini-services-install.sh"
    sh "$SCRIPT_DIR/mini-services-build.sh"

    # 复制 mini-services-start.sh 到 mini-services-dist 目录
    echo "  - 复制 mini-services-start.sh 到 $BUILD_DIR"
    cp "$SCRIPT_DIR/mini-services-start.sh" "$BUILD_DIR/mini-services-start.sh"
    chmod +x "$BUILD_DIR/mini-services-start.sh"
else
    echo "ℹ️  mini-services 目录不存在，跳过"
fi

# 将所有构建产物复制到临时构建目录
echo "📦 收集构建产物到 $BUILD_DIR..."

# 复制 Next.js standalone 构建输出
if [ -d ".next/standalone" ]; then
    echo "  - 复制 .next/standalone"
    cp -r .next/standalone "$BUILD_DIR/next-service-dist/"
fi

# 复制 Next.js 静态文件
if [ -d ".next/static" ]; then
    echo "  - 复制 .next/static"
    mkdir -p "$BUILD_DIR/next-service-dist/.next"
    cp -r .next/static "$BUILD_DIR/next-service-dist/.next/"
fi

# 精简 standalone 运行时体积（部署包瘦身，均不影响运行）：
#  - typescript 仅构建期需要，standalone server.js 运行时不加载；
#  - sharp(@img) 只保留 linux-x64 原生二进制，部署宿主机为 linux-x64。
if [ -d "$BUILD_DIR/next-service-dist/node_modules/typescript" ]; then
    echo "  - 精简 standalone: 移除 typescript（仅构建期需要）"
    rm -rf "$BUILD_DIR/next-service-dist/node_modules/typescript"
fi
if [ -d "$BUILD_DIR/next-service-dist/node_modules/@img" ]; then
    echo "  - 精简 standalone: 移除非 linux-x64 的 sharp 二进制"
    find "$BUILD_DIR/next-service-dist/node_modules/@img" -mindepth 1 -maxdepth 1 -type d ! -name "*linux-x64*" -exec rm -rf {} + 2>/dev/null || true
fi

# 复制 public 目录
if [ -d "public" ]; then
    echo "  - 复制 public"
    cp -r public "$BUILD_DIR/next-service-dist/"
fi

# Python 不继承 workspace-agent 的 /home/z/.venv。若项目包含 Python 源码或
# 依赖清单，在构建期将生产依赖固化到产物，并保持 Python 源码的项目相对路径。
PROJECT_DIR="$NEXTJS_PROJECT_DIR" BUILD_DIR="$BUILD_DIR" \
    bash "$SCRIPT_DIR/python-runtime-build.sh"

# 有 Preview 数据库时复制现有数据；没有时直接在部署产物中初始化空库。
# 模板源码不携带 db/custom.db，不能依赖 dev.sh 必须在 Deploy 前成功运行过。
PROJECT_DIR="$NEXTJS_PROJECT_DIR" BUILD_DIR="$BUILD_DIR" \
    bash "$SCRIPT_DIR/database-runtime-build.sh"

# ---------------------------------------------------------------------------
# Orchard Core 后端（Banafsheh.Web）— self-contained linux-x64。
# 部署宿主机没有 .NET 运行时，后端必须以 self-contained 形式随包携带；
# 否则 Caddy 把 /orchard/* 反代到 localhost:3005 时永远是 502
# （浏览器表现为 ERR_INVALID_RESPONSE）。
# 优先复用 backend/publish-production 预发布产物；缺失时若能找到 dotnet SDK
# 则现场重新发布；两者都不可用才降级为"仅前端"并给出醒目告警。
# ---------------------------------------------------------------------------
ORCHARD_PUBLISH_DIR="$NEXTJS_PROJECT_DIR/backend/publish-production"
if [ -z "${DOTNET_BIN:-}" ]; then
    DOTNET_BIN=""
    for _candidate in "/tmp/my-project/.dotnet" "$HOME/.dotnet" "/usr/share/dotnet" "/usr/lib/dotnet" "/opt/dotnet"; do
        if [ -x "$_candidate/dotnet" ]; then
            DOTNET_BIN="$_candidate/dotnet"
            break
        fi
    done
    if [ -z "$DOTNET_BIN" ] && command -v dotnet >/dev/null 2>&1; then
        DOTNET_BIN="$(command -v dotnet)"
    fi
fi

# 构建机未预装 dotnet SDK 且 git 内也没有预发布产物时，自举安装 SDK 后现场发布。
# bun install 能成功说明构建机有外网，SDK 下载（约 220MB）是可用的一次性成本；
# 这样即使预发布产物不在 git/工作区，部署包也能带上完整 Orchard 后端。
# 注：若构建机时钟异常导致 NuGet 签名校验误判（NU3018/NU3037/NU3028），
# 发布步骤会失败——但下方已有兜底逻辑继续打包前端，不会拖死整个部署。
if [ ! -f "$ORCHARD_PUBLISH_DIR/Banafsheh.Web.dll" ] && [ -z "$DOTNET_BIN" ]; then
    echo "⚙️  构建机未预装 dotnet SDK，尝试自举安装（dotnet-install.sh）..."
    DOTNET_BOOTSTRAP_DIR="/tmp/dotnet-sdk-8"
    # 复用已有自举 SDK：/tmp 在同一构建环境内可能残留上次部署装好的 SDK，
    # 每次重下 220MB 既慢又可能碰上 CDN 抽风。
    if [ ! -x "$DOTNET_BOOTSTRAP_DIR/dotnet" ]; then
        mkdir -p "$DOTNET_BOOTSTRAP_DIR"
        # 注意必须用 bash：dotnet-install.sh 含 bash 专有语法，dash/sh 直接
        # 报 "Syntax error: redirection unexpected"（实测教训）。
        if { curl -fsSL https://builds.dotnet.microsoft.com/dotnet/scripts/v1/dotnet-install.sh -o /tmp/dotnet-install.sh \
                || curl -fsSL https://dot.net/v1/dotnet-install.sh -o /tmp/dotnet-install.sh; } \
            && bash /tmp/dotnet-install.sh --channel 8.0 --install-dir "$DOTNET_BOOTSTRAP_DIR" --no-path; then
            echo "✅ dotnet SDK 自举完成"
        else
            echo "⚠️  dotnet SDK 自举失败（无外网或下载失败），将跳过 Orchard 后端"
        fi
    fi
    [ -x "$DOTNET_BOOTSTRAP_DIR/dotnet" ] && DOTNET_BIN="$DOTNET_BOOTSTRAP_DIR/dotnet"
fi

if [ ! -f "$ORCHARD_PUBLISH_DIR/Banafsheh.Web.dll" ] && [ -n "$DOTNET_BIN" ]; then
    echo "🔨 未找到 Orchard 预发布产物，使用 $DOTNET_BIN 现场 self-contained 发布..."
    (
        cd "$NEXTJS_PROJECT_DIR/backend" || exit 1
        # 若构建机时钟异常，已签名包的 countersignature 可能被误判（NU3018/NU3037/
        # NU3028）。实测本环境时钟是准的、fresh restore 可直接成功；此开关仅作为
        # 兼容异常时钟宿主机的保险，正常宿主机上无副作用。包完整性仍由 hash 校验。
        DOTNET_NUGET_SIGNATURE_VERIFICATION=false \
        DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1 \
            "$DOTNET_BIN" publish src/Banafsheh.Web -c Release -r linux-x64 --self-contained true -o publish-production
    ) || echo "⚠️  Orchard dotnet publish 失败，继续后续打包步骤"
fi

if [ -f "$ORCHARD_PUBLISH_DIR/Banafsheh.Web.dll" ]; then
    echo "🌱 收集 Orchard Core 后端 → orchard-service-dist"
    mkdir -p "$BUILD_DIR/orchard-service-dist"
    cp -r "$ORCHARD_PUBLISH_DIR/." "$BUILD_DIR/orchard-service-dist/"
    # 去掉 pdb 调试符号，控制部署包体积
    find "$BUILD_DIR/orchard-service-dist" -name "*.pdb" -delete 2>/dev/null || true
    # 修剪 Orchard 本地化卫星资源：站点只面向 fa/ar（英语资源编译在主 DLL 内），
    # 其余语言目录各约 2MB、合计约 40MB，纯瘦身不影响任何功能。
    for loc_dir in "$BUILD_DIR/orchard-service-dist/Localization"/*/; do
        [ -d "$loc_dir" ] || continue
        lang=$(basename "$loc_dir")
        case "$lang" in
            fa|ar) ;;
            *) rm -rf "$loc_dir" ;;
        esac
    done
    chmod +x "$BUILD_DIR/orchard-service-dist/dotnet-runtime/dotnet" 2>/dev/null || true
    # self-contained 布局的启动器是原生 apphost（内嵌 hostfxr + 同目录运行时），
    # 必须可执行，否则部署机上 ./Banafsheh.Web 无法启动 → /orchard/* 502。
    chmod +x "$BUILD_DIR/orchard-service-dist/Banafsheh.Web" 2>/dev/null || true
    echo "✅ Orchard 后端已入包 ($(du -sh "$BUILD_DIR/orchard-service-dist" | cut -f1))"
else
    echo "⚠️  警告: Orchard Core 后端未包含在部署包中（无预发布产物且未找到 dotnet SDK）。"
    echo "    部署后 /orchard/* 将返回 502；前端部署不受影响。"
fi

# 复制 Caddyfile（如果存在）
if [ -f "Caddyfile" ]; then
    echo "  - 复制 Caddyfile"
    cp Caddyfile "$BUILD_DIR/"
else
    echo "ℹ️  Caddyfile 不存在，跳过"
fi

# ---------------------------------------------------------------------------
# 打包平台环境变量：把工作区 gitignored 的 .env（Banafsheh__Sms__* 等 secrets）
# 复制为包内 .env.production，部署机 start.sh 启动时加载（平台已显式设置的同名
# 变量优先，不覆盖）。密钥只随部署包上宿主机 —— 永不进 git 仓库。
# DATABASE_URL 必须剔除：部署宿主机使用打包数据库路径（/app/db/custom.db），
# 若把沙盒路径带进去，start.sh 会误判为"外部数据库"并指向不存在的文件。
# ---------------------------------------------------------------------------
if [ -f "$NEXTJS_PROJECT_DIR/.env" ]; then
    echo "  - 打包 .env → .env.production（剔除 DATABASE_URL；secrets 不进 git）"
    grep -v '^DATABASE_URL=' "$NEXTJS_PROJECT_DIR/.env" > "$BUILD_DIR/.env.production" || true
fi

# 复制 start.sh 脚本
echo "  - 复制 start.sh 到 $BUILD_DIR"
cp "$SCRIPT_DIR/start.sh" "$BUILD_DIR/start.sh"
chmod +x "$BUILD_DIR/start.sh"

# ---------------------------------------------------------------------------
# 磁盘空间守卫：实测事故（2026-12-12 07:53）——构建产物 ~1.2GB 落盘后剩余空间
# 只剩 ~500MB，tar 需要 ~436MB，写入中途耗尽 → tar 静默退出 0、压缩包不存在，
# 下方 gzip -t 校验报 "No such file" → 发布失败。这种"临门一脚"的失败必须
# 在打包前就发现。700MB = 实测包体 436MB + 安全余量；同时主动清掉历史残留包。
# ---------------------------------------------------------------------------
rm -f /tmp/build_fullstack_*.tar.gz 2>/dev/null || true
AVAIL_MB=$(df -m / 2>/dev/null | awk 'NR==2 {print $4}' | grep -E '^[0-9]+$' || echo 0)
if [ "$AVAIL_MB" -lt 700 ]; then
    echo "❌ 磁盘剩余空间不足: ${AVAIL_MB}MB < 700MB（构建产物 ~1.2GB + 压缩包 ~436MB 需要同时落盘）。"
    echo "   请先清理空间（旧构建目录/备份/日志）后重试 publish。"
    exit 1
fi
echo "💾 磁盘空间检查通过: ${AVAIL_MB}MB 可用"

# 打包到 $BUILD_DIR.tar.gz
PACKAGE_FILE="${BUILD_DIR}.tar.gz"
echo ""
echo "📦 打包构建产物到 $PACKAGE_FILE..."
cd "$BUILD_DIR" || exit 1
tar -czf "$PACKAGE_FILE" .
cd - > /dev/null || exit 1

# 归档完整性校验：部署机上解包失败 = 部署失败，出包前先验一遍
gzip -t "$PACKAGE_FILE" && echo "✅ 归档完整性校验通过 (gzip -t)" || {
    echo "❌ 归档校验失败，终止构建（避免带病包上线）"
    exit 1
}

echo "📊 构建目录体积: $(du -sh "$BUILD_DIR" | cut -f1)"

# 成功出包后清理构建目录（tar.gz 保留在 /tmp 供平台取走，构建目录不再需要）。
# 不清理的话每次成功部署也残留 ~400MB，同样会累积到磁盘满。
rm -rf "$BUILD_DIR"

echo ""
echo "✅ 构建完成！所有产物已打包到 $PACKAGE_FILE"
echo "📊 打包文件大小:"
ls -lh "$PACKAGE_FILE"
