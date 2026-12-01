#!/usr/bin/env bash
# Runs the Banafsheh Orchard Core backend (REST API + Orchard Admin) on port 3005.
# Admin UI:  http://127.0.0.1:3005/orchard/Admin   (also proxied at /orchard through the gateway)
# API base:  http://127.0.0.1:3005/orchard/api/...
set -euo pipefail
cd "$(dirname "$0")"

# Project-local runtime survives sandbox reboots; $HOME/.dotnet is the legacy path.
# Absolute path is mandatory: $0 may be relative and we cd further down.
export PATH="/home/z/my-project/.dotnet:$HOME/.dotnet:$PATH"
export DOTNET_CLI_TELEMETRY_OPTOUT=1
export DOTNET_NOLOGO=1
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

exec dotnet run --project src/Banafsheh.Web -c Debug --no-launch-profile
