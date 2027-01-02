# Hosting an evening

You need a computer that stays on. Everyone else needs only a phone.

| | Good for |
| --- | --- |
| [**The program**](#the-program) | An evening now and then. Nothing to set up |
| [**Docker**](#docker) | A server that's always on, or an address that stays the same |

## The program

On macOS or Linux, in a terminal:

```bash
curl -fsSL https://github.com/ivanwe2/urcade/releases/latest/download/install.sh | sh
```

On Windows, in PowerShell:

```powershell
irm https://github.com/ivanwe2/urcade/releases/latest/download/install.ps1 | iex
```

Your server's page opens in the browser. Open a room, and let everyone scan the QR code. **Keep the window open while you play.** Closing it stops Urcade.

- **Next time:** `urcade` in a terminal, or Urcade in the Start menu.
- **Update:** the same line again. On Windows, close Urcade first.
- **Lost the page?** Start Urcade once more. It shows the page of the one that's running.
- **To play on your phone,** tap **Add another admin device** on the page and scan the code. Then your phone runs the evening.

**Two ways for phones to get in,** on the server's page:

| | |
| --- | --- |
| **From anywhere** | Through Cloudflare's quick tunnel. The address is new every time. The code appears once phones can use it: after seconds, on a busy evening after up to half an hour. So start Urcade before your guests arrive |
| **Only this Wi-Fi** | At once, and without the internet. Windows may ask whether Urcade can use the network: allow it for private networks. Phones may dim their screens |

**Downloaded by hand?** Take the file for your computer from the [release page](https://github.com/ivanwe2/urcade/releases/latest) and unpack it first. Windows and macOS don't know who made it, and say so:

- **Windows:** "More info", then "Run anyway".
- **macOS:** try to open it once. Then System Settings, **Privacy & Security**, and **Open Anyway** at the bottom. The one line above saves you this.

**Where it keeps its things:** `%LOCALAPPDATA%\Urcade` on Windows, `~/Library/Application Support/Urcade` on macOS, `~/.local/share/urcade` on Linux. Delete that folder and it has forgotten everything. The program itself is in `%LOCALAPPDATA%\Programs\Urcade`, or in `~/.local/lib/urcade` with a link in `~/.local/bin`.

## Docker

```bash
mkdir urcade && cd urcade
curl -fLO https://github.com/ivanwe2/urcade/releases/latest/download/compose.yaml
docker compose --profile share up --detach
docker compose logs hub
```

That one file is all there is. In Windows' PowerShell write `curl.exe` instead of `curl`. Docker Compose has to be 2.24 or newer.

The log shows two things:

- **A link to run the server.** Open it on this computer within an hour. It works once.
- **The public address,** ending in `trycloudflare.com`.

On the server's page tap **Add another admin device** and scan the code with your phone. From then on your phone is all you need: open a room, and let everyone scan the QR code.

## Update

In the same folder:

```bash
curl -fLO https://github.com/ivanwe2/urcade/releases/latest/download/compose.yaml
docker compose --profile share up --detach
```

A game that's running stops for a few seconds and goes on. Everyone keeps their seat and their points. Only a quick tunnel can get a new address, when the release brings a new version of it, so don't update it in the middle of an evening.

From 0.3 on, the page of every [release](https://github.com/ivanwe2/urcade/releases) has the file of that version. To go back, start that one the same way.

## From the source

To run what's on `main`, or your own changes:

```bash
git clone https://github.com/ivanwe2/urcade.git && cd urcade
docker compose --profile share up --build --detach
```

Everything else on this page works the same.

## Is it really ours?

Docker's file names the image by its fingerprint, and the install lines refuse any file but the one the release was tested with. GitHub signs where everything was built. With its [command line tool](https://cli.github.com) you can check that for each file of a release:

```bash
gh attestation verify compose.yaml --repo ivanwe2/urcade
gh attestation verify oci://ghcr.io/ivanwe2/urcade:latest --repo ivanwe2/urcade
```

## The AI model

Optional. Without it the games use their written questions and jokes. It works the same with the program and with Docker.

On the server's page tap **Connect a model**. Type its address, or tap one that was found on this computer. **Show its models** lists what's there, **Try it** asks for a question. It should come back within about 10 seconds. Then **Save**. The games use it from the next question on.

| | Address | Key |
| --- | --- | --- |
| [OpenRouter](https://openrouter.ai), many cloud models | `https://openrouter.ai/api/v1` | Yes |
| [Ollama](https://ollama.com) on this computer | `http://localhost:11434/v1` | No |
| [LM Studio](https://lmstudio.ai) on this computer | `http://localhost:1234/v1` | No |
| llama.cpp, vLLM and others | wherever yours is, usually ending in `/v1` | Maybe |

A model at home keeps names and answers at home. A cloud model gets to see them, and the page says so.

**A key** can be typed only over `https` or on this computer, stays on the server, and is never shown again. A new address needs its key typed again.

**With Docker, a model on this computer doesn't answer?** Urcade runs in a container, so to the model it's another machine:

- The model has to listen to the network, not only to its own computer. For Ollama set `OLLAMA_HOST=0.0.0.0`, in LM Studio turn on "Serve on Local Network". Docker Desktop on Windows and macOS usually doesn't need this.
- On Linux a firewall may be in the way. With Ubuntu's: `sudo ufw allow from 172.16.0.0/12 to any port 11434 proto tcp`

Prefer a file? `MODEL_URL`, `MODEL_NAME` and `MODEL_KEY` in `.env` still work, see `.env.example`. They win over the page.

## Which address, with Docker

| | Good for | Know this |
| --- | --- | --- |
| **Quick tunnel** (`--profile share`) | A first try. No account | Cloudflare promises nothing. A new address takes seconds to work, on a busy evening up to half an hour, and the page says when it does. It changes when the tunnel restarts. Then everyone has to scan again, and the host gives the seats back with a code |
| **Tailscale Funnel** (`--profile funnel`) | Regular evenings | The address stays, so phones keep their seats and their names. Needs a free account |
| **A proxy of your own** | You have a domain already | Point it at port 8080 and set `URCADE_URL`. Set `TRUST_PROXY` to its address as the hub sees it |
| **Home Wi-Fi** | When the internet is down | Open `http://<this computer's address>:8080` and set `URCADE_URL` to it. Phones may dim their screens |

### Tailscale Funnel

Once, in [Tailscale's admin console](https://login.tailscale.com/admin/dns): turn on **MagicDNS** and **HTTPS Certificates**. Funnel has to be allowed in the access rules; the console offers to add it the first time.

```bash
docker compose --profile funnel up --detach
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
| You lost the server's page | Start Urcade once more. With Docker: `docker compose exec hub bun run admin-link` |
| There's no code to scan yet | The internet doesn't know the new address yet. It comes by itself. A restart only starts the wait again |
| The AI host only tells jokes it has told before | The model is off or too slow. Tap **Try it** on the server's page |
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
