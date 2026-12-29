# 12. A program to download, with the tunnel next to it

**Date:** 2026-12-29. **Adds to:** [getting connected](0004-getting-connected.md) and [a release is one file](0011-a-release-is-one-file.md).

**Decision:** next to the container there's one archive per system. It holds Urcade as a single program made by Bun, with the page inside, and Cloudflare's tunnel program just as Cloudflare made it. Starting Urcade opens the server's page in the browser. The code is the same as in the container; `apps/desktop` only adds what a computer at home needs.

**Whoever sits at the computer runs the server.** Every start opens the page with a link that works once. There's no password to lose: start Urcade again.

**Two ways in, one at a time.** The front door listens only to this computer, so no firewall asks anything. The tunnel gets a door of its own, and only there Cloudflare's word about a visitor's address is believed. "Only this Wi-Fi" closes that one and opens a door on the home network instead. It can be switched only at the computer itself.

**An address is shown once phones can use it.** Cloudflare's program reports success before the internet knows the new address. That [usually takes seconds and sometimes 20 minutes or more](https://github.com/cloudflare/cloudflared/issues/1835). We ask the name servers in charge directly, because a normal one would remember the first "no" for a while and keep phones on the same Wi-Fi out. A new tunnel wouldn't help: it gets a new name, and the wait starts again.

**When we can't tell, we believe the address.** Only "there is no such name" and somebody else's answer count as a no. Trouble in our own network must never take away an address that works.

**No signature for now.** Windows and macOS warn about programs they don't know when a browser downloaded them. The one-line install avoids most of that. What we could buy or apply for is in the [plan](../plans/v0.3.md).

**What it costs:** about 100 MB per download, most of it Bun. And six kinds of computer have to be tried before each release, which GitHub does.
