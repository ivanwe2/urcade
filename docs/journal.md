# Journal

What happened, what broke, what we changed. Newest first.

## 2026-12-29: skeleton

- **Done:** workspaces, the hub with a strict CSP, Docker, CI, and docs for the new design.
- **Measured:** a WebSocket through a quick tunnel opens in 0.2 s and answers in about 28 ms. The container stops in 0.3 s.
- **Open:** the image is 570 MB, because it keeps the build tools. To fix before 0.2.

## 2026-12-29: planning

- **Changed:** from Go to TypeScript on Bun, from timers to phases, from replaying actions to saved state. See [decisions](decisions).
- **Found in the old plan:** the store had no way to save a room after creating it, the order for Who's the Bot couldn't have passed its own check, and nobody was assigned to write the human answers for the blind test.
- **Tried:** both models write usable Bulgarian questions. The local one is cleaner but tamer, the cloud one funnier but with grammar mistakes.
- **ork:** the local model takes 4 requests at once: 217 tokens a second in total, against 112 for one.
