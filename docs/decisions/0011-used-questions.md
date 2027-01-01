# 11. The server remembers which questions were used

**Date:** 2027-01-01. **Adds to:** [3. Phases and saved state](0003-phases-and-saved-state.md).

**Decision:** a game marks what it has used with `ctx.use('geo-12')` and reads the whole list, oldest first, from `ctx.used`. The hub keeps the list for each game, across rooms.

**Why:** a room and everything in it is deleted after the evening, so until now the same group could get the same questions again the next week. A quiz lives from questions nobody has seen. Who's the Bot has the same problem with its written ones.

**Why only ids:** this is the first thing that outlives a room. An id is small letters, digits and "-", 40 at most, so no name and no answer fits in by accident. There are no times and no room in the list, only the order.

**What it costs:** two rooms at the same time can get the same question. When everything has been used, a game takes what's longest ago.
