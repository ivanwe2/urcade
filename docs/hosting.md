# Hosting an evening

You need a computer with Docker that stays on. Everyone else needs only a phone.

## Start

```bash
git clone https://github.com/ivanwe2/urcade.git && cd urcade
docker compose --profile share up --build --detach
docker compose logs hub
```

The log shows two things:

- **A link to run the server.** Open it on this computer within an hour. It works once.
- **The public address,** ending in `trycloudflare.com`.

On the server's page tap **Add another admin device** and scan the code with your phone. From then on your phone is all you need: open a room, and let everyone scan the QR code.

## The AI model

Optional. Without it the games use their written questions and answers.

```bash
cp .env.example .env     # then fill in MODEL_URL, MODEL_NAME and MODEL_KEY
docker compose --profile share up --detach
```

On the server's page tap **Try it**. A question should come back within about 10 seconds. If it takes longer, or says `cut-off` or `timeout`, the model probably thinks before it answers: see `MODEL_EXTRA` in `.env.example`.

A local model keeps names and answers at home. A cloud model gets to see them.

## Which address

| | Good for | Know this |
| --- | --- | --- |
| **Quick tunnel** (`--profile share`) | Most evenings. No account | The address changes when the tunnel restarts. Then everyone has to scan again, and the host gives the seats back with a code |
| **Your own fixed address** | Regular evenings | Point any HTTPS proxy or tunnel at port 8080 and set `URCADE_URL`. Set `TRUST_PROXY` to the proxy's address as the hub sees it |
| **Home Wi-Fi** | When the internet is down | Open `http://<this computer's address>:8080` and set `URCADE_URL` to it. Phones may dim their screens |

The hub can restart as often as it likes. Everyone goes on where they were.

## When something goes wrong

| What | Do this |
| --- | --- |
| Someone's battery died | Menu, tap the person, **Move to another phone**, scan the code with the new one |
| Somebody uninvited is in the room | Menu, tap them, **Remove**, then **Lock the room** |
| The link opened inside Viber or Messenger | Open it in Safari or Chrome. The page offers it |
| You lost the server's page | `docker compose exec hub bun run admin-link` |
| A game is stuck or broken | Menu, **Skip this** or **End the game**. Points from earlier games stay |
| Everything is odd | `docker compose restart hub`. Nobody loses their seat |

## Before the evening

- [ ] Open a room and join with your own phone, on mobile data
- [ ] Fill the room with made-up players: `docker compose exec hub bun run bots --room CODE -n 8`
- [ ] Play one round of each game
- [ ] Try the model on the server's page

## Stop

```bash
docker compose --profile share down        # the address is gone
docker compose --profile share down -v     # and everything the server remembers
```
