#!/usr/bin/env bash
# Runs the Banafsheh Orchard Core backend (REST API + Orchard Admin) on port 3005.
# Admin UI:  http://127.0.0.1:3005/orchard/Admin   (also proxied at /orchard through the gateway)
# API base:  http://127.0.0.1:3005/orchard/api/...
set -euo pipefail
cd "$(dirname "$0")"

export PATH="$HOME/.dotnet:$PATH"
export DOTNET_CLI_TELEMETRY_OPTOUT=1
export DOTNET_NOLOGO=1
export ASPNETCORE_URLS="http://127.0.0.1:3005"
export ASPNETCORE_ENVIRONMENT="${ASPNETCORE_ENVIRONMENT:-Development}"

mkdir -p src/Banafsheh.Web/App_Data

exec dotnet run --project src/Banafsheh.Web -c Debug --no-launch-profile
