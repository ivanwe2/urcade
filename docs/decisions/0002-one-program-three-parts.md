# 2. One program, three parts

**Date:** 2026-12-29

**Decision:** hub, engine and games are separate packages in one process. Only JSON crosses between them. The engine is one pure function.

**Why:** connections and games stay apart, but there's one thing to start and nothing to break between services at a party. A pure engine needs no mocks in tests and can run in a browser later.

**Instead of:** a service per game. More to install, more to fail, no gain at 20 players.
