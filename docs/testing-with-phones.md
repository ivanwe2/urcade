# A test round with real phones

About 50 minutes. Bots have played all of this. People have played only Who's the Bot and Mafia, once, on 30 December. So this is about everything a bot can't notice.

**You need** the computer, two phones (best an iPhone and an Android), and one of them on mobile data. Buttons are in the phone's language; here they're in both.

**Something odd?** Take a screenshot, write down which phone and what you tapped, and go on. You don't have to find out why.

## 1. Start, 10 minutes

```bash
cd ~/projects/urcade && git pull
docker compose --profile funnel up --build --detach
docker compose logs funnel    # the first time: a link to log in to Tailscale
docker compose logs hub       # the link to your server's page, and later the public address
```

Before the first time, turn on **MagicDNS** and **HTTPS Certificates** in [Tailscale's console](https://login.tailscale.com/admin/dns).

- [ ] The hub's log says `Phones anywhere can use https://…`
- [ ] The link in the log opens **Your server / Твоят сървър** on the computer. It works once, for an hour. A new one: `docker compose exec hub bun run admin-link`

A phone can't find the address? A new one takes up to 10 minutes to get around. Try mobile data, then wait.

## 2. Getting in, 5 minutes

- [ ] On the computer: **Add another admin device / Добави още едно устройство**. Scan it with your phone. Your phone now runs the server, and you can forget the computer
- [ ] On your phone: open a room in Bulgarian, type your name. You see a QR code and five letters
- [ ] The second phone, on mobile data, scans your screen and gets in with a name and a character
- [ ] The second phone taps a game it would like. You see its face on that game
- [ ] Send yourself the link in Viber or Messenger and open it there. The page should offer to open in the real browser

## 3. Who's the Bot, 10 minutes

Fill the room with bots. `CODE` is the five letters:

```bash
docker compose exec hub bun run bots --room CODE -n 5
```

Pick **Who's the Bot / Кой е ботът**, length **Short / Кратка**, and start. While it runs:

- [ ] **Lock one phone for a full minute.** Unlock it: it's back in the same place within a few seconds
- [ ] **Turn the Wi-Fi off** on a phone in the middle of typing an answer. The answer still arrives
- [ ] **Pull the plug on the server.** The game goes on within 10 seconds, with the same time left:

```bash
docker compose kill hub && docker compose --profile funnel up --detach
```

- [ ] The host's phone makes sounds. The bell at the top turns them off
- [ ] Everything can be read without scrolling around, and big buttons are easy to hit

## 4. Mafia, 10 minutes

Same room, at least 6 with the bots.

- [ ] You see your role only while your finger is on the card
- [ ] At night, look at the other phone from two metres away. Can you tell who has a role? You shouldn't
- [ ] Join late with a third phone or a private window: you watch, and you're in the next game
- [ ] **Menu / Меню**, tap a person, **Move to another phone / Премести на друг телефон**. Scan it with another phone: it takes over that seat

## 5. Team Quiz, 10 minutes

Same room, at least 4 with the bots. Pick **Team Quiz / Отборен куиз**, length **Short**. The questions are in Bulgarian.

- [ ] Two phones in one team: each sees the other's vote at once, and both can change theirs
- [ ] A phone in another team doesn't see that vote before the answer is shown
- [ ] The close-ups: the photo is there at once, also on mobile data, and with the answer it moves away to the whole thing
- [ ] **Menu / Меню**, pause: the clock stops and the question is covered on every phone
- [ ] Is there enough time to argue? Are the questions too easy or too hard?
- [ ] It gets from the first question to the winners without anybody running it

## 6. The AI model, 5 minutes

On your server's page, **Connect a model / Свържи модел**: address, key if it needs one, and pick it from the list. A key can be typed only over `https` or on the computer itself.

- [ ] **Try it / Пробвай** brings a question within about 10 seconds
- [ ] Play Who's the Bot again. Is the bot hard to find? Is it funny? Does it go too far?
- [ ] Turn the model off in the middle of a game. The game goes on

## 7. When you're done

- [ ] Which Bulgarian sentences sound wrong? Screenshots are enough
- [ ] What did you have to think about, even for a second?
- [ ] For each game: would you play it again next week?

If something broke, this helps to find it. There are no names or answers in it:

```bash
docker compose logs hub --since 1h
```

**Back to the version from before:** `git switch --detach v0.2.0`, and the first command again. **Stop everything:** `docker compose --profile funnel down`.
