#!/usr/bin/env bash
# Banafsheh Dental Clinic — sandbox service supervisor.
# Ensures the three runtime services are listening; starts any that are down.
# Intended to be invoked periodically (platform cron scheduler / agent turn)
# and manually after reboots.
#
#   port 3000 : Next.js dev server (frontend)
#   port 3005 : Orchard Core backend (REST API + Admin, /orchard path base)
#   port 8181 : gateway router (platform edge -> orchard/frontend routing)
#
# Services are started DOUBLE-FORKED (setsid + immediate orphaning) so they
# survive the end of the calling shell/session.
set -u

LOG=/tmp/supervisor.log
ts() { date '+%Y-%m-%d %H:%M:%S'; }

port_up() {
  ss -tln 2>/dev/null | awk '{print $4}' | grep -E ":$1\$" | grep -q .
}

start_detached() {
  # $1 = path of a loop script. Double-fork so the loop becomes an orphan
  # owned by init and is never reaped with the calling session.
  bash -c "(setsid bash '$1' < /dev/null > /dev/null 2>&1 &); exit"
}

export PATH="$HOME/.local/bin:$HOME/.bun/bin:$HOME/.dotnet:$PATH"
SCRIPTS=/home/z/my-project/scripts

if ! port_up 3005; then
  echo "[$(ts)] orchard (3005) down -> starting" >> "$LOG"
  start_detached "$SCRIPTS/loop-orchard.sh"
fi

if ! port_up 3000; then
  echo "[$(ts)] next dev (3000) down -> starting" >> "$LOG"
  start_detached "$SCRIPTS/loop-next.sh"
fi

if ! port_up 8181; then
  echo "[$(ts)] gateway-router (8181) down -> starting" >> "$LOG"
  start_detached "$SCRIPTS/loop-gateway.sh"
fi

sleep 1
echo "[$(ts)] supervisor pass done (3000=$(port_up 3000 && echo up || echo down) 3005=$(port_up 3005 && echo up || echo down) 8181=$(port_up 8181 && echo up || echo down))" >> "$LOG"
