# 3. Games are phases, and the room's state is saved

**Date:** 2026-12-29. **Replaces:** `Apply` with timers as effects, and replaying actions after a restart.

**Decision:** a game lists its phases, and the engine runs time limits, early endings, late taps, people leaving, pause and scores. The whole room is saved as JSON after every event.

**Why:** those are the parts every game gets wrong, and AI-written games most of all. Saved state makes a restart a load, survives an update of a game's code, and leaves no log of everyone's answers. The game clock stops during a restart, so no timer runs out while the hub is down.

**What it costs:** fast action games don't fit and would need a second mode.
