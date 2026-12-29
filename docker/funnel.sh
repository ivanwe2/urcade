#!/bin/sh
# Starts Tailscale and writes down the address it got, so the hub can put it in the QR code.
# The hub gets nothing but this one line. It never talks to Tailscale itself.
rm -f /address/url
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
