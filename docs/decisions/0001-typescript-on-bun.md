# 1. TypeScript on Bun

**Date:** 2026-12-29. **Replaces:** Go on the server.

**Decision:** one language for the server, the rules and the screens. Bun runs the server.

**Why:** JavaScript is what browsers run, so the same engine and the same game file work on the server, in tests, in bots, and later in a browser tab without a server. A game is one folder in one language, which is easiest for contributors and AI agents. Bun has SQLite and WebSockets built in and builds one file for Windows, macOS and Linux.

**Instead of:** Go (every game in two languages, no route to the browser), Rust to WebAssembly (still needs JavaScript for screens), MoonBit and Gleam (small communities, agents know them less).

**What it costs:** a bigger download than Go. Bun is younger than Node, so only the hub may use Bun's own APIs.
