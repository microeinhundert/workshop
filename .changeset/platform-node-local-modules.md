---
'@microeinhundert/harness-kit': minor
---

Breaking for `@microeinhundert/harness-kit/effect/platform-node`: it now exports only `@effect/platform-node`'s local-process modules (`NodeServices`, `NodeRuntime`, `NodeFileSystem`, `NodePath`, `NodeChildProcessSpawner`, `NodeStdio`, `NodeTerminal`, `NodeSink`, `NodeStream` and `NodeCrypto`). Its HTTP, socket, WebSocket, worker, cluster and Redis modules are gone, and with them the bundled `undici`, `ws` and Redis client, which made up about 1.5 MB of the package; a custom Policy that calls a web service uses `FetchHttpClient` from `@microeinhundert/harness-kit/effect`.
