# Journal

What happened, what broke, what we changed. Newest first.

## 2027-01-02, night: close-ups

- **Done:** a new stage in the quiz. A small piece of a photo, four answers, and then the photo moves away until you see that the dried mud is an elephant. 47 of them, all free to use, each with its source.
- **Needed no change to the engine.** The photos are part of the quiz's screens. A phone could look through all of them, so their names say nothing, and which one it is comes from the server.
- **Found by looking:** `shots` said all was well, but it had never photographed the new screen. To it that was one more question after a stage card. Now a screen with something else on it counts as a new one.
- **Most of the time went into finding photos.** Wikimedia Commons limits how much a stranger may search and download. Its categories and its ready-made sizes are the friendly way.
- **A model can't check what it can't see:** it was sure that the capacitors under a processor are its cache.
- **Changed:** the warm-up has 5 questions now and the numbers 3, so the whole quiz takes about as long as before.

## 2027-01-02: 0.3 catches up

- **Done:** the published image and the download have everything from `main`, the quiz too. Installed, played, killed in the middle of a game and updated on six kinds of computer, all fine.
- **A red check that wasn't ours:** GitHub had no Mac free for 15 minutes and gave up. The same trial passes now.
- **Two decisions had the number 11.** Three branches were open at once. The ones about releases are 12 and 13 now.
- **Found because a test failed once:** the lock that keeps two Urcades from running at once was let go by the garbage collector when nothing referred to it. The program happened to refer to it, so nobody would have noticed. Now it holds by itself.
- **Changed:** the README starts with a picture. `./dev bun tools/cover.ts` makes it again when the screens change, with made-up people.
- **Waits for a person:** reading the code about security, and clicking through the download on a Windows and a Mac.

## 2027-01-01: a quiz in teams

New Year's Eve went by without Urcade. They played a quiz in teams, with one phone for each team, and that was the trouble: one person answers and the others watch. So now there's a quiz where everybody votes and the team's answer is what most of them chose.

- **Needed no change for teams.** Votes that only a team sees, captains, latecomers and bets all fit into the contract as it is.
- **Needed one change:** a game couldn't know what was asked last week, because everything goes with the room. [Decision 11](decisions/0011-used-questions.md).
- **The code was a day's small part, the questions were the big one.** AI models all know the same quiz. Asked for surprising questions they also surprise everybody with the same ones, so 15 of ours had to go.
- **Broke before anybody saw it:** six answers and about 30 notes were wrong, and every one of them sounded right. The code in "The Matrix" isn't sushi recipes, its designer only likes to say so.
- **Confirmed that no AI should judge answers:** the local model was sure and wrong in 20 of 310. The better one knows nothing of the last months, and told us that Bulgaria has never won Eurovision.
- **Changed:** `shots` takes a picture of a phase again when it follows another one. A reveal after a number doesn't look like one after a question, and nobody would have looked at it.
- **Changed:** the test that checks what a game imports read `.ts` files as `.tsx` and didn't look into folders.

## 2026-12-30, night: the first people

Ivan with two phones, a friend with a third, 5 bots, and Claude in a seat of its own. One game of Who's the Bot, one of Mafia, over Tailscale Funnel, with a real model connected on the page.

- **Worked:** joining by QR code, the model's answers and stories in time, an AI at the table, no error in the log.
- **Broke, now fixed:** the first login to Tailscale. Its container gives up after a minute and makes a new link, so the link in the log was usually dead.
- **Broke, now tested:** the bot's questions spoke to one person ("Ivan, what's your excuse?"), and nobody else could answer.
- **Nobody understood:** the detective asked "Whose card do you want to see?", saw no card, and asked about the same person three nights in a row. The answer had come in the morning, behind a panel that didn't say so.
- **Changed after a question from the table:** if it's Mafia, why are there wolves? Now there are killers, a detective, and a town. And why do the losers get points? They don't any more.
- **Decided:** the dead get nothing either, even when their side wins. For the evening a team game is worth 3 points to each winner and nothing to anybody else.
- **Changed:** the made-up players no longer put a number behind their answers. The model took it for part of the answer and joked about "forty fingers".
- **Changed:** a name typed by a friend ("ivan") looked different from one written by the bot ("Ivan"), and gave it away. Ivan's idea: tag people with @. Now every name in a question or an answer is a tag, whoever wrote it and however it was typed.
- **Read all the rules again, and found in Mafia:** nobody was told how many killers there are, or what the other roles do. The dead were allowed to talk, so a dead detective could have ended the game. The doctor couldn't see whom they had protected. One night in the kitchen put you out of the game, now it takes two in a row.
- **And in Two Truths and a Lie:** the round ended with the last guess, so nobody had time to defend themselves. It takes at least 20 seconds now.
- **Then Mafia twice in Bulgarian.** The hub was killed during the second game. It was up again after 0.6 seconds, everyone was back within 1.7, and the clock went on with the same 5 seconds left.
- **The model's Bulgarian** has slips: a wrong article, a made-up word now and then. The prompt asks for plain words now. Whether that helps, the next games will show.
- **Broke, now tested:** made-up players couldn't come into a room where others had been before, because their names were taken.

## 2026-12-29, night: 0.3, the download

- **Done:** Urcade as a program for five systems, installed with one line. It opens its page, gets an address on the internet or opens to the home Wi-Fi, keeps the computer awake, and survives being killed. See [decision 13](decisions/0013-a-program-to-download.md).
- **The trial release went through:** `v0.3.0-rc.1` put the image on GitHub's registry, with GitHub's proof of which commit and which workflow made it.
- **Why quick tunnels failed this evening:** Cloudflare's own name servers didn't know the new addresses yet. Ours took 4 minutes at 20:42, 17 at 21:25 and 23 at 21:57, and worked from that moment on. Others [report up to 22](https://github.com/cloudflare/cloudflared/issues/1835). Urcade waits for it now and says so.
- **Broke on GitHub's machines, now tested:** the page wasn't in the finished program, because a folder keeps only its last name there. On Windows, the Start menu link failed for user names with letters from another alphabet.
- **A check that passed for the wrong reason:** on Windows it looked for a tunnel left behind under a path that Windows writes differently, so it could never have found one. The trial now has to see the tunnel first.
- **Found by reading and by both reviewers, now tested:** a slow answer about the old address could end up in the QR code after switching to Wi-Fi.
- **Found by DeepSeek's review, now fixed:** an update that failed at the last step deleted the version from before.
- **Found by trying:** somebody who already uses Cloudflare's program would never have got an address, because it read their settings.
- **ork:** the local model wrote the data folder, the browser, staying awake and the licence list. Good code with one real bug, and one job that ran out of turns one line before the end.
- **Played through the real tunnel:** a whole game with 5 bots who came in from the internet. The switch to the Wi-Fi was refused from there, as it should be.
- **Not tried:** a person clicking on it, on Windows or a Mac.

## 2026-12-29, evening: 0.3, the published image

- **Done:** a tag builds, tries and publishes the image for both kinds of processor. A release is one `compose.yaml` that needs nothing next to it. See [decision 12](decisions/0012-a-release-is-one-file.md).
- **Tried:** the server was updated from 0.2.0 in the middle of a game. It was away for 6 seconds, and all 5 players finished. Going back to 0.2.0 works the same way. Two real browsers with the old page open loaded the new one by themselves and kept their seats.
- **Found:** Cloudflare's quick tunnels got addresses that public name servers didn't know, also without Urcade. Our page put them into the QR code all the same. That goes into part 4.
- **Decided:** Tailscale stays on 1.104.7, which their own `stable` label points to and which we've tried, not on the newer 1.106.
- **Not tried:** publishing itself. Only a real tag can show it.

## 2026-12-29, afternoon: 0.3, the first two parts

- **Done:** the AI model is connected on the admin page, without a file or a restart. Everyone can wish for the next game.
- **Broke, now tested:** a model's server that never stops talking took the whole hub down. Its answers have a size limit now.
- **Found in the real container:** Ubuntu's firewall blocks a container from reaching a model on its own computer. The page and the hosting guide say what to do, and CI checks the way with a real container.
- **Found in pictures:** guests had to scroll past a big QR code before they could wish for anything. They see people and games first now. The host's phone still starts with the code.
- **Changed:** on the results, a tap on a game takes the host to its options. "Another game" became "Back to the lobby".
- **A test that failed once in twelve:** it asked for the admin's link before the hub had printed it. The hub was fine.
- **ork** can't review from a linked working copy (`git worktree`) in Docker mode. From a clone it can.
- **Not tried:** a real model, because its key is Ivan's to type.

## 2026-12-29, night: 0.2, a better evening

- **Done:** the AI host in both games, latecomers, sound, the QR code on every phone, an AI at the table over MCP, Tailscale Funnel, and a [kit for new games](making-a-game.md). `v0.1.0` marks the version before all this.
- **Rehearsed** through a public address: Who's the Bot and Mafia with 7 bots, one more who came late, and Claude Haiku in a seat of its own. The hub was killed once, in the middle of a game. No move was refused, and the hub used 55 MB. Haiku won Who's the Bot.
- **Broke, now tested:** in Who's the Bot the bot's answer turned over below the edge of the screen on most phones. Nobody would have seen the best moment of the round. Found by looking at pictures of every phase, which is why `shots` exists now.
- **Broke, now tested:** an AI agent whose room was gone went on asking, and that counted as guessing codes. It could have kept everyone on the same Wi-Fi from joining.
- **Broke, now tested:** in a group of more than 6 the bot could quote an answer, with its author's name, that was never shown to anyone.
- **Found by following our own guide in a fresh clone:** two tests that failed as soon as there was a new game.
- **Decided:** Mafia's narrator doesn't get the names of the living, so it can't point at anyone, not even by accident.
- **Security review** of the MCP seat by the local model: 3 findings. One was real, a wrong answer when the room closes at that very moment. The other two weren't.
- **The proof of the kit:** DeepSeek got the whole game as one order and wrote nothing in 26 turns, because it planned everything again in each one. With one file at a time, DeepSeek and the local model both got it right in 11 to 17 turns each. We took the local one's. The guide now says so.
- **Not tried:** a real phone, the model connected to the hub, and Funnel past the login. In the rehearsal the model's server refused every request, so the written lines carried the evening. That showed that they repeated themselves, which is fixed.

## 2026-12-29: a dress rehearsal with bots

- **Played:** a whole evening through a public tunnel, 12 players who kept losing their connection, both games to the end, the hub killed in the middle. One tap came too late, nothing else went wrong. The hub used 26 MB.
- **Tried:** the game's real prompts on both models. Both write answers that pass for a friend's. The cloud one is funnier and answers in 2 to 8 seconds. The local one took 20 to 50, most likely because it thinks first.
- **Broke, now fixed:** a model that thinks out loud would have hit our limit of 600 tokens every time.
- **Found by reading the engine again, now tested:** a late reply from the model could land in the next game, a phase could end during a pause, and a late tap on "skip" skipped the next phase too.
- **Changed:** the image went from 570 to 379 MB. The hub is one file in it.
- **Still open:** real phones, the model in the hub itself, and people.

### Notes for ork, now issues 327 to 330 there

- `ork doctor --try` says "exited -1" when a setup command isn't in `allow_commands`. Saying the real reason would save the search.
- In Docker mode the model's `grep` needs `git` in the image. Nothing says so until a job fails.
- A plan's checks run in a folder without `worktree.setup`, so `node_modules` is missing there. Installing as the first plan check works.
- A model whose replies are cut off again and again goes on until its turns run out.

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
