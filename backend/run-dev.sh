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

# AutoSetup on a fresh App_Data requires an admin password (first-boot site
# creation). Credentials come from the environment — never hard-coded
# (same contract as docker-compose / the deploy platform). Read the
# gitignored project .env if the platform didn't set the variable.
# NOTE: sed exits non-zero when a listed file is missing; under
# `set -euo pipefail` that would kill the script silently, so only probe
# files that actually exist and tolerate an empty result.
if [ -z "${OrchardCore__OrchardCore_AutoSetup__Tenants__0__AdminPassword:-}" ]; then
  _env_files=""
  [ -f ../.env ] && _env_files="../.env"
  [ -f .env ] && _env_files="$_env_files .env"
  if [ -n "$_env_files" ]; then
    _env_pw="$(sed -n 's/^ORCHARD_ADMIN_PASSWORD=//p' $_env_files 2>/dev/null | head -1 || true)"
    # Strip surrounding double/single quotes: .env files quote values for
    # dotenv parsing, but the exported shell variable must carry the RAW
    # password (a literal quote inside the value made AutoSetup create an
    # admin account nobody could log into).
    _env_pw="${_env_pw%\"}"; _env_pw="${_env_pw#\"}"; _env_pw="${_env_pw%\'}"; _env_pw="${_env_pw#\'}"
    [ -n "$_env_pw" ] && export OrchardCore__OrchardCore_AutoSetup__Tenants__0__AdminPassword="$_env_pw"
    unset _env_pw
  fi
  unset _env_files
fi

# SMS provider config (Banafsheh.Identity OTP delivery) and seeding gates
# (owner-requested accounts, fix 7) from the same gitignored .env. Exported
# as ASP.NET env config keys (Banafsheh__Sms__* -> Banafsheh:Sms:*) and
# NEVER echoed/logged here.
# Supported providers: SmsIr (verify template: ApiKey + TemplateId, optional
# CodeParameterName, default CODE) and Kavenegar (ApiKey, optional Sender).
for _sms_key in Banafsheh__Sms__Provider \
                Banafsheh__Sms__ApiKey \
                Banafsheh__Sms__TemplateId \
                Banafsheh__Sms__CodeParameterName \
                Banafsheh__Sms__Sender \
                Banafsheh__Seeding__AdminPassword \
                Banafsheh__Seeding__BaharehPassword \
                Banafsheh__Seeding__BanafshehPassword \
                Banafsheh__Seeding__TestAccounts \
                OPENROUTER_API_KEY; do
  if [ -z "${!_sms_key:-}" ]; then
    _sms_val="$(sed -n "s/^${_sms_key}=//p" ../.env .env ../sms.env 2>/dev/null | head -1 || true)"
    _sms_val="${_sms_val%\"}"; _sms_val="${_sms_val#\"}"; _sms_val="${_sms_val%\'}"; _sms_val="${_sms_val#\'}"
    if [ -n "$_sms_val" ]; then export "$_sms_key=$_sms_val"; fi
  fi
done
unset _sms_key _sms_val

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
# Single-file self-contained publish (2026-12-30): the deployment pipeline's
# compressed bundle ships NO Banafsheh.Web.dll — the managed code is embedded
# in the native apphost ./Banafsheh.Web (EnableCompressionInSingleFile). Run
# the apphost directly (ContentRoot = src/Banafsheh.Web so App_Data resolves
# exactly like the historical layout); no SDK or PATH dotnet is needed.
if [ -f publish-production/Banafsheh.Web ] && [ ! -f publish-production/Banafsheh.Web.dll ]; then
  chmod +x publish-production/Banafsheh.Web 2>/dev/null || true
  cd src/Banafsheh.Web
  exec ../../publish-production/Banafsheh.Web
fi
# Self-contained publish (what the deployment pipeline ships): brings its own
# .NET runtime files (libcoreclr.so, ...) but NOT a dotnet-runtime/ folder —
# the launcher is the native apphost ./Banafsheh.Web (embeds hostfxr).
# Prefer `dotnet <dll>` so ContentRoot stays src/Banafsheh.Web (App_Data,
# wwwroot resolve exactly like the historical bin/Debug layout); the runtime
# bundle path is kept for legacy publish layouts; the apphost is the last
# resort when no SDK exists anywhere.
if [ -f publish-production/Banafsheh.Web.dll ]; then
  DOTNET_LAUNCH=""
  for _d in "$(command -v dotnet 2>/dev/null || true)" \
           "/tmp/dotnet-sdk-8/dotnet" "/tmp/my-project/.dotnet/dotnet" \
           "/home/z/my-project/.dotnet/dotnet" "$HOME/.dotnet/dotnet" \
           "/usr/share/dotnet/dotnet" "/usr/lib/dotnet/dotnet"; do
    if [ -n "$_d" ] && [ -x "$_d" ]; then DOTNET_LAUNCH="$_d"; break; fi
  done
  if [ -n "$DOTNET_LAUNCH" ]; then
    cd src/Banafsheh.Web
    exec "$DOTNET_LAUNCH" ../../publish-production/Banafsheh.Web.dll
  fi
  if [ -x publish-production/dotnet-runtime/dotnet ]; then
    cd src/Banafsheh.Web
    exec ../../publish-production/dotnet-runtime/dotnet ../../publish-production/Banafsheh.Web.dll
  fi
  chmod +x publish-production/Banafsheh.Web 2>/dev/null || true
  cd src/Banafsheh.Web
  exec ../../publish-production/Banafsheh.Web
fi

exec dotnet run --project src/Banafsheh.Web -c Debug --no-launch-profile
