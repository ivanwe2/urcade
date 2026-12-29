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
| **Quick tunnel** (`--profile share`) | A first try. No account | Cloudflare promises nothing. The address changes when the tunnel restarts. Then everyone has to scan again, and the host gives the seats back with a code |
| **Tailscale Funnel** (`--profile funnel`) | Regular evenings | The address stays, so phones keep their seats and their names. Needs a free account |
| **A proxy of your own** | You have a domain already | Point it at port 8080 and set `URCADE_URL`. Set `TRUST_PROXY` to its address as the hub sees it |
| **Home Wi-Fi** | When the internet is down | Open `http://<this computer's address>:8080` and set `URCADE_URL` to it. Phones may dim their screens |

### Tailscale Funnel

Once, in [Tailscale's admin console](https://login.tailscale.com/admin/dns): turn on **MagicDNS** and **HTTPS Certificates**. Funnel has to be allowed in the access rules; the console offers to add it the first time.

```bash
docker compose --profile funnel up --build --detach
docker compose logs funnel     # shows a link the first time. Open it and approve the machine
docker compose logs hub        # "Phones anywhere can use https://urcade.<your tailnet>.ts.net"
```

The first visit takes up to a minute, while the certificate is made. The address may need a few minutes more until every phone's network knows it, so do this the day before.

Urcade gets a machine of its own in your tailnet. Give it a tag, and a rule that lets it reach nothing: it only has to be reached. The game itself never talks to Tailscale.

**Tailscale on this computer already?** Then it's one command, and the address is this computer's name:

```bash
sudo tailscale funnel --bg 8080
```

Put `URCADE_URL=https://<this computer>.<your tailnet>.ts.net` and `TRUST_PROXY=gateway` into `.env`, and start with `docker compose up --detach`. `sudo tailscale funnel --https=443 off` takes the address away again.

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

With Tailscale, say `--profile funnel` instead.

## An AI at the table

Menu, **Seat an AI**. You get an address for any agent that speaks [MCP](https://modelcontextprotocol.io). With Claude Code:

```bash
claude mcp add --transport http urcade <the address>
claude "Join the Urcade room as Claude and play until the evening is over."
```
