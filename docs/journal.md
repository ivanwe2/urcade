# Journal

What happened, what broke, what we changed. Newest first.

## 2026-12-29: the screens

- **Done:** joining, lobby, host menu, scoreboard, podium, admin page, and phone screens for all games, in Bulgarian and English.
- **Tested in WebKit and Chromium:** a whole game, the hub killed mid-round, a tap without a network, a second tab, a seat moved to a new phone.
- **Decided:** two fonts come with the page, Unbounded and Onest. Both have proper Bulgarian letters. Nothing is loaded from other servers.
- **Decided:** in Mafia a tile is never greyed out at night. It would tell the neighbour what your role can't choose.

## 2026-12-29: the hub

- **Done:** sessions, admin link, rooms, limits, handing over a seat, the public address, the model client. The store and the model client were written by ork.
- **Reviewed twice by other models.** ork's reviewer found three corner cases in the model client and proved each with a test. A security review by DeepSeek found six things: a first admin link that never expired, connections that strangers could use up, a header anyone can make up, and smaller ones. All but one are fixed.
- **Not changed:** a stranger who knows the room code can take seats. The host can lock the room and remove them.
- **Broke, now tested:** after a restart, the time the hub was down counted as being away, and everyone would have been out. An orderly restart told phones that the room was closed.
- **Broke, now tested:** a mistake in a game's view would have stopped the whole server.

## 2026-12-29: the rules of both games

- **Done:** Who's the Bot and Mafia, and `urcade check`. 1,000 random games of each found nothing wrong.
- **Changed:** options name their default. "The first one is the default" broke when JavaScript sorted `'4', '2', '6'` by itself.
- **Changed:** every engine step works on a copy made through JSON. Two names for one object used to stay together until the first restart.
- **Changed:** games can remember something between two games in a room. Who's the Bot needs it for leftover questions.
- **Found by simulation (ork):** Mafia with 6 players was 4 points harder for the village than our table said. The doctor's harmless first night used up a choice. Now it doesn't count, and all 30 cases fit.
- **ork:** the simulation took 9 minutes on the local model and ran out of turns, because the failing case was our mistake, not its own.

## 2026-12-29: engine

- **Done:** the game contract, the engine as one pure function, and `checkGame`. `games/highest` is the example.
- **Broke, now tested:** the engine asked to be woken at a time in the past once a phase's shortest time was over. The hub would have spun in a loop.
- **Broke, now tested:** `checkGame` missed a counter kept outside the state. It now compares the whole state of two plays of one seed, not only what players see.
- **Measured:** an event with 20 players takes 5 to 8 µs.
- **Decided:** a game says `twin: null` when it deals no secrets. It can't be left out, so nobody forgets to think about it.

## 2026-12-29: skeleton

- **Done:** workspaces, the hub with a strict CSP, Docker, CI, and docs for the new design.
- **Measured:** a WebSocket through a quick tunnel opens in 0.2 s and answers in about 28 ms. The container stops in 0.3 s.
- **Open:** the image is 570 MB, because it keeps the build tools. To fix before 0.2.

## 2026-12-29: planning

- **Changed:** from Go to TypeScript on Bun, from timers to phases, from replaying actions to saved state. See [decisions](decisions).
- **Found in the old plan:** the store had no way to save a room after creating it, the order for Who's the Bot couldn't have passed its own check, and nobody was assigned to write the human answers for the blind test.
- **Tried:** both models write usable Bulgarian questions. The local one is cleaner but tamer, the cloud one funnier but with grammar mistakes.
- **ork:** the local model takes 4 requests at once: 217 tokens a second in total, against 112 for one.
