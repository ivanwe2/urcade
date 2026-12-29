# 10. The AI model is connected on the admin page

**Date:** 2026-12-29. **Adds to:** the settings in `.env`, which still work and win.

**Decision:** an admin types the address, the key and the model's name on the page, tries it, and saves it. The key is kept in the hub's database, unencrypted. It's written, never read back.

**Why:** a file and a restart are too much for somebody who isn't a programmer, and a phone can't do either.

**Why not encrypted:** the hub needs the key without anybody typing a password after a restart, so the key to the key would lie right next to it. It would look safer and not be safer.

**Why a new address loses the key:** otherwise a stolen admin phone could send it anywhere, by typing an address of its own.

**What it costs:** an admin can make the hub call any address. What comes back is only names of models, or one question.
