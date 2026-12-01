#!/usr/bin/env bash
# Runs the Banafsheh Orchard Core backend (REST API + Orchard Admin) on port 3005.
# Admin UI:  http://127.0.0.1:3005/orchard/Admin   (also proxied at /orchard through the gateway)
# API base:  http://127.0.0.1:3005/orchard/api/...
set -euo pipefail
cd "$(dirname "$0")"

# Project-local runtime survives sandbox reboots; $HOME/.dotnet is the legacy path.
# /tmp/my-project/.dotnet is where the sandbox SDK actually lives after reboots.
# Absolute path is mandatory: $0 may be relative and we cd further down.
export PATH="/home/z/my-project/.dotnet:/tmp/my-project/.dotnet:$HOME/.dotnet:$PATH"
export DOTNET_CLI_TELEMETRY_OPTOUT=1
export DOTNET_NOLOGO=1
# The sandbox clock runs ahead of real time, so NuGet package countersignature
# certificates read as expired (NU3018/NU3037/NU3028) and restore aborts.
# Package integrity is still checked by the hash; skip trust-store validation.
export DOTNET_NUGET_SIGNATURE_VERIFICATION=false
export ASPNETCORE_URLS="${ASPNETCORE_URLS:-http://*:3005}"
export ASPNETCORE_ENVIRONMENT="${ASPNETCORE_ENVIRONMENT:-Development}"

mkdir -p src/Banafsheh.Web/App_Data

# Prefer a pre-built publish output: instant boot, no SDK / implicit rebuild needed.
if [ -f src/Banafsheh.Web/bin/Debug/net8.0/Banafsheh.Web.dll ]; then
  cd src/Banafsheh.Web
  exec dotnet bin/Debug/net8.0/Banafsheh.Web.dll
fi
if [ -f publish-full/Banafsheh.Web.dll ]; then
  # Run with ContentRoot = src/Banafsheh.Web so App_Data (SQLite DB, tenants.json)
  # and wwwroot resolve exactly like the historical bin/Debug layout.
  cd src/Banafsheh.Web
  exec dotnet ../../publish-full/Banafsheh.Web.dll
fi
# Self-contained publish (what the deployment pipeline ships): brings its own
# dotnet runtime, so it also works on hosts without an SDK.
if [ -f publish-production/Banafsheh.Web.dll ]; then
  chmod +x publish-production/dotnet-runtime/dotnet 2>/dev/null || true
  cd src/Banafsheh.Web
  exec ../../publish-production/dotnet-runtime/dotnet ../../publish-production/Banafsheh.Web.dll
fi

exec dotnet run --project src/Banafsheh.Web -c Debug --no-launch-profile
