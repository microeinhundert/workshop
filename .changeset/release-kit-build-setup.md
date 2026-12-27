---
'@microeinhundert/release-kit': patch
---

The reusable workflow takes an optional `build-setup` input, a command run only in the jobs that build, after `setup`, for what only the build needs (a browser install, a code generator). `setup` is unchanged and still runs in every job. Run `npx release-kit workflow` to write the new copy.
