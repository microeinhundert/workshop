---
'@microeinhundert/harness-kit': patch
---

self-protection no longer refuses a write whose target an expansion builds from a path that only holds `git` or `harness-kit` inside a longer name, such as `projects/harness-kit/apps/docs/…/github.mdx` or `.git/harness-kit-notes`: the segments of the session state folder `git/harness-kit` now count only as whole names, while `.git/harness-kit` and `$(git rev-parse --git-dir)/harness-kit` are still refused.
