# 4. How phones reach the server

**Date:** 2026-12-29

**Decision:** a web page, so one version serves every phone and computer. A Cloudflare quick tunnel is the easy way to a public address, Tailscale Funnel the one with a fixed address, home Wi-Fi the fallback.

**Why:** a quick tunnel needs no account. It has no uptime guarantee, and its address changes on restart, which costs phones their cookie. So the host can hand a seat to any phone with a code.

**Later:** WebRTC with one browser as the host (0.5). The host has to stay awake, because iPhones suspend a locked tab, and some networks need a relay.

**Not possible:** Bluetooth from a web page. Safari on iOS doesn't have it, and browsers can only connect to a device, not be one. It needs a native app.
