#!/bin/sh
# Starts Tailscale and writes down the address it got, so the hub can put it in the QR code.
# The hub gets nothing but this one line. It never talks to Tailscale itself.
rm -f /address/url

# The first time, a person has to open a link and log in. containerboot gives them one minute, then
# starts over with a new link and the old one is dead. So the login happens here, and this waits.
# Tailscale's own log stays out of the way, or nobody would find the link.
if [ -z "$TS_AUTHKEY" ]; then
  socket=/tmp/login.sock
  tailscaled --tun=userspace-networking --statedir="$TS_STATE_DIR" --socket="$socket" > /tmp/login.log 2>&1 &
  daemon=$!
  trap 'kill "$daemon"; exit 0' TERM INT
  state=''
  tries=0
  while [ "$tries" -lt 15 ]; do
    state=$(tailscale --socket="$socket" status --json --peers=false 2>/dev/null | sed -n 's/^ *"BackendState": "\([A-Za-z]*\)",*$/\1/p')
    case "$state" in '' | NoState) ;; *) break ;; esac
    tries=$((tries + 1))
    sleep 1
  done
  if [ "$state" = NeedsLogin ]; then
    echo 'Tailscale needs you once. Open the link below and approve this machine. There is no hurry.'
    tailscale --socket="$socket" up --accept-dns=false --hostname="$TS_HOSTNAME" &
    wait $! && echo 'Logged in.'
  fi
  kill "$daemon"
  wait "$daemon"
fi

/usr/local/bin/containerboot &
boot=$!
trap 'kill "$boot"; rm -f /address/url' TERM INT

last=''
while kill -0 "$boot" 2>/dev/null; do
  # Only once it's connected. Before that the name is empty, or an old one.
  state=$(tailscale status --json --peers=false 2>/dev/null)
  name=''
  case "$state" in
    *'"BackendState": "Running"'*) name=$(printf '%s\n' "$state" | sed -n 's/^ *"DNSName": "\([a-z0-9.-]*\)\.",*$/\1/p' | head -n 1) ;;
  esac
  if [ "$name" != "$last" ]; then
    last=$name
    if [ -n "$name" ]; then echo "https://$name" > /address/url; else rm -f /address/url; fi
  fi
  sleep 5
done
wait "$boot"
