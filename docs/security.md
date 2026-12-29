# Sessions and security

There are no accounts. A phone gets a secret key, and a room code lets it into a room. Every decision is made on the server.

## Sessions

- **Device:** a random 256-bit key in a cookie with `HttpOnly`, `Secure` and `SameSite=Lax`, valid for a year. The database holds only its SHA-256.
- **Seat:** tied to the device. A locked phone, a reload or a change of network brings the person back to the same place.
- **Two open tabs:** the last one is active, the other shows "Continue here".
- **Missing player:** 60 seconds of grace, then the game goes on without them. They can come back at any time.
- **Admin:** the first start prints a one-time link in the terminal, good for an hour. The program for Windows, macOS and Linux makes one at every start and opens it in the browser: whoever sits at the computer runs the server. The device that opens it becomes the admin and can pair another one with a QR code. `docker compose exec hub bun run admin-link` makes a new one.
- **Handing over a seat:** the host shows a one-time code, valid for 5 minutes. The old phone loses the seat.

## Threats

| Threat | Defence |
| --- | --- |
| A stranger finds the public address | Only the admin opens rooms. The code is 5 letters and dies with the room |
| Guessing codes | A limit on wrong codes per address and one for the whole server. A party shares one address, so the first allows for 20 phones. Whoever has a seat gets back in regardless |
| Using up all connections | 80 per address, 300 in all, and one that doesn't go into a room is closed after 10 seconds. People with a seat always get in |
| Uninvited guests | The host locks the room and removes them |
| Made-up addresses in headers | Believed only from our own tunnels, and from each only what it writes itself: Cloudflare's header means nothing when it comes through another proxy |
| An AI agent's seat | A 256-bit key for one seat in one room. The host makes it and can take it back. The agent sees what a phone in its seat would see |
| Players' text that gives orders to an agent | Marked as part of the game. The agent's owner decides what else it may do, so give it only Urcade's tools |
| The tunnel stays open after a crash | It ends when the program ends, however that happened. Tried on every system before each release |
| The home network | The program listens only to its own computer. "Only this Wi-Fi" opens it to the network at home, never on an address the whole internet can reach, and can be switched only at the computer itself |
| Settings lying around | The program reads no `.env` from the folder it's started in, and Cloudflare's program gets an empty settings file, not somebody's own |
| Another person on the same computer | Can see the one-time link for a moment while the browser starts. It works once, so whoever comes second finds it used |
| A break-in through the tunnel | Tailscale runs in a container of its own. The hub gets one line from it, the address, and never its key or its control socket |
| Another site opens a WebSocket as the player | `Origin` check and a `SameSite` cookie |
| A player reads the network traffic for roles | A view holds only what's allowed. `checkGame` looks for leaks in every game |
| The admin sees too much | The admin page is built from public data only, with the same check |
| A forged or late move | Every move is checked against its schema, phase and seat. Time is the server's. At most 10 messages a second, 4 KB each |
| Code in a name or an answer | React prints text, not HTML. The CSP allows scripts only from the server itself |
| Posing as someone else | Names are unique in a room, look-alike letters included |
| "Ignore your instructions" to the bot | Player text is data. The model has no tools, gets no secrets and only returns JSON that fits a shape |
| Somebody wants the AI model's key | It goes to the server and never comes back: no page, message or log has it. It's sent only to the address it was typed for, redirects aren't followed, and a new address starts without it. No key is taken over plain HTTP, except on the server's own computer |
| A broken or hostile model server | A limit on time and on the size of its answer. What it says has to fit a shape |
| A hole in the program itself | A container without root, read-only, no capabilities |
| Someone else's game (from 0.4) | Rules in a sandbox without network, screens in an isolated frame |
| A vulnerable library | `bun audit` and Dependabot in CI |
| A program swapped on its way to you | A release names every image by its fingerprint: ours, Cloudflare's and Tailscale's. The install lines know the checksum of every download, and Cloudflare's program is checked before it gets into one. GitHub signs where ours was built, and [anyone can check it](hosting.md#is-it-really-ours) |
| A step in the release that isn't ours | The workflows use four of GitHub's own actions and Bun's, each fixed to one commit. The image is tried before it gets its name, and a person publishes the release |

Keys live on the server, in its configuration or its database, never in the repo. In the database they're as readable as in a file: whoever can read the server's disk can read them. A replaced key is wiped from it. Logs hold no names, answers, roles or cookies.

## What the model sees

Names, questions and answers from the room go into the prompt. A local model keeps them at home. With a cloud model they leave the house, and the settings say so.

## Home network mode

Over plain HTTP the cookie can't be `Secure`, and phones may fall asleep, because keeping the screen on needs HTTPS. It's a fallback.

## Reporting a problem

Use GitHub's private vulnerability reporting, not a public issue.
