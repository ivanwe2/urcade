# Sessions and security

There are no accounts. A phone gets a secret key, and a room code lets it into a game. Every decision is made on the server.

## Sessions

- **Device:** a random 256-bit key in a cookie with `HttpOnly`, `Secure` and `SameSite=Lax`, valid for a year. The database holds only its SHA-256.
- **Seat:** tied to the device. A locked phone, a reload or a change of network brings the person back to the same place.
- **Two open tabs:** the last one is active, the other shows "Continue here".
- **Missing player:** 60 seconds of grace, then the game goes on without them. They can come back at any time.
- **Host:** creates the room with a password. Gone for 60 seconds, and the role passes to the player who joined next.
- **New phone:** a one-time code from the old one, valid for 10 minutes. Comes in stage 4.

## Threats

| Threat | Defence |
| --- | --- |
| A stranger finds the public address | Only the host password creates a room. The code is 5 letters and expires 15 minutes after the last person leaves |
| Guessing codes | A limit on wrong codes per address and one for the whole server. The room locks when the game starts |
| Another site opens a WebSocket as the player | `Origin` check and a `SameSite` cookie |
| A player reads the network traffic for roles | `View` sends only what's allowed. A shared test looks for leaked secrets in every game |
| A forged move | `Apply` checks every move. Time is the server's. At most 10 messages a second, 4 KB each |
| Code in a name or an answer | React prints text, not HTML. The CSP allows scripts only from the server itself |
| "Ignore your instructions" to the bot | Player text is data. The model has no tools, gets no secrets and only returns JSON that fits a schema |
| A hole in the program itself | Its own container, no root. The firewall lets it reach Tailscale and the model's port, nothing else at home |
| A vulnerable library | `govulncheck`, `npm audit` and Dependabot in CI |

The host password and the model's key live in the server's configuration, never in the repo. Logs hold no answers, roles or cookies.

## To verify in stage 0

- **The player's real address behind Funnel.** Tailscale wraps the connection in `ipn.FunnelConn`, whose `Src` is documented as the client's address. The per-address limit depends on it, so check it with a phone on mobile data. If it doesn't hold, only the server-wide limit remains.

## Home network mode

If the internet is down, the server can listen on the home network over plain HTTP. Then the cookie can't be `Secure` and phones may fall asleep, since Screen Wake Lock needs HTTPS. It's off by default and turned on with a flag.

## Reporting a problem

Until there's a `SECURITY.md`, use GitHub's private vulnerability reporting, not a public issue.
