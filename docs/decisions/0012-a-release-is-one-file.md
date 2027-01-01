# 12. A release is one file and one image that was tried

**Date:** 2026-12-29. **Adds to:** [getting connected](0004-getting-connected.md).

**Decision:** a tag builds the image, tries it, and only then gives it its name. The release holds one `compose.yaml` that names every image by its fingerprint and has the files for Tailscale written into it. A person publishes the release.

**Why one file:** a copy of the repo is a lot to ask of somebody who only wants to play, and it needs `git` and a build.

**Why it's generated:** `tools/release-compose.ts` makes it from the `compose.yaml` we develop with. Two files kept by hand would drift apart, and a test compares them.

**Why fingerprints:** a name like `latest` can mean something else tomorrow. A fingerprint can't, so everybody runs what was tried.

**Why try it before naming it:** whoever asks for the latest version never gets one that doesn't start. The trial updates a server in the middle of a game, on both kinds of processor.

**What it costs:** a security fix in Cloudflare's or Tailscale's program reaches people only with our next release. Dependabot tells us about them every week.
