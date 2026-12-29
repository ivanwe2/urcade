# 9. An AI at the table, over MCP

**Date:** 2026-12-29

**Decision:** the host invites an AI agent and gets an address with a secret in it. Behind it is a small MCP server with four tools: `join`, `look`, `wait`, `act`. We wrote it ourselves, about 150 lines for the protocol. It speaks the version of July 2026, where every request stands alone, and the older ones that start with `initialize`.

**Why MCP:** every agent worth inviting speaks it, and none needs a program of ours.

**Why the secret in the address:** it's the one thing every agent can be given. It's good for one seat in one room and dies with the room.

**Why not the official library:** it brings Express, Hono and a dozen more packages for sign-in flows we don't have. What we need is four methods and JSON.

**Why `wait` and no stream:** an agent can only act on what a tool returns. `wait` returns the moment there's something to do.

**Tried with:** the official MCP Inspector, and Claude Haiku, which joined a room of bots, answered in Bulgarian and won.
