# The local model

The model writes answers and stories. It never decides rules, points or roles, and every game works with it off.

It's reached through any OpenAI-compatible server. The address, the key and the model's name are configuration.

## Choosing one

A blind test with 40 questions, in Bulgarian and in English separately. Two people look for the bot's answer among human ones, for each candidate:

- Qwen4-35B-A3B
- Qwen3.8-27B
- BgGPT-3 27B

The one that gets caught least often wins. It can be a different one per language.

## Settings

- No long thinking, at most 80 characters, a JSON schema.
- It has the 60 seconds while people write, so speed isn't the problem.
- **To sound like the group:** 5 to 8 human answers from earlier rounds go in as examples of style, only from people who agreed to it.

## When it fails

1. An answer that's empty, too long, the same as a player's, or says it's an AI is asked for once more.
2. If that fails too, or there's no answer 20 seconds before writing ends, the game uses a prepared one. Every question has 3 per language.
3. A round with a prepared answer is marked and stays out of the study.

## Mafia's narrator

It gets only what's public, such as "player 4 died, night 2". Role names go in only after the game ends. Templates replace it when it's off.
