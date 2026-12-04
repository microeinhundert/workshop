---
'@microeinhundert/harness-kit': patch
---

`@microeinhundert/harness-kit/effect/platform-node` now exports only `@effect/platform-node`'s local-process modules (`NodeServices`, `NodeRuntime`, `NodeFileSystem`, `NodePath`, `NodeChildProcessSpawner`, `NodeStdio`, `NodeTerminal`, `NodeSink`, `NodeStream` and `NodeCrypto`), so the package no longer bundles `undici`, `ws` and the Redis client, about 1.5 MB no hook or configuration used.
