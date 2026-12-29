# The AI model

The model writes questions, answers and stories. It never decides rules, points or roles, and every game works with it off.

It's reached through any OpenAI-compatible server: local (llama.cpp, Ollama, LM Studio) or cloud. An admin [connects it on the server's page](hosting.md#the-ai-model).

"Compatible" means something else everywhere, so `model-setup.ts` knows a few ways to ask and remembers the one that worked:

- **Not thinking first** has a different switch at OpenRouter, DeepSeek, Ollama and the rest. The address decides which one is sent. A server that refuses it is asked again without.
- **A schema** isn't known everywhere. Then it goes into the instructions, in words.
- **Strict servers** get neither a temperature nor a limit.

## Rules for every request

- Player text goes in as data, apart from the instructions.
- The reply must fit a schema, and the game checks it: length, language, repeats.
- One more try after a bad reply. Then the fallback, which every request has to bring.
- A deadline. A late reply is thrown away.

## Who's the Bot

- **Its answer** is written before the round starts, so timing gives nothing away. It gets 5 to 8 earlier answers as examples of how this group writes.
- **Its questions** come from a separate request that knows the names, earlier questions and answers, and the no-go topics.

## Choosing one

By playing real rounds at the rehearsal. The bar: a tester finds the bot in no more than 10 of 20 rounds.

**Speed matters as much as wit.** A comment has about 15 seconds. Tried in Bulgarian on 29 December 2026, with 7 requests at once: DeepSeek V4.1 Flash took 2 to 12 seconds, a local model that thinks first 25 to 90. Leave thinking off (it is by default, but not with `.env`: see `MODEL_EXTRA` there), or it will mostly be too late and the written lines take over.

## The host's voice

`ctx.say` puts a line on every phone. In both games the model writes it.

- **Who's the Bot:** it comments on every round and gives a toast at the end.
- **Mafia:** the narrator gets only what the whole village knows, and never the names of the living. Everything goes in only after the game ends. `game.test.ts` collects every request and checks that.
- **Nobody waits for it.** It writes while something else is on the screen, and a written line or none takes its place.
