# The AI model

The model writes questions, answers and stories. It never decides rules, points or roles, and every game works with it off.

It's reached through any OpenAI-compatible server: local (llama.cpp, Ollama, LM Studio) or cloud. The address, the key and the model's name are configuration.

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

## Mafia's narrator, from 0.2

It gets only what's public, such as "player 4 died, night 2". Role names go in only after the game ends. Written lines replace it when it's off.
