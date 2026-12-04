/**
 * `@microeinhundert/harness-kit/effect/platform-node`: the `@effect/platform-node` modules the kit is built and bundled
 * with, for a configuration or a custom policy, so it runs on the copy the command line has already loaded.
 *
 * Only the modules of a local process: its runtime, file system, paths, standard I/O, terminal, streams, crypto and
 * child processes (`NodeServices` provides them as one layer). The package's HTTP server and client, sockets,
 * WebSockets, workers, cluster and Redis modules are left out, since the bundle would otherwise carry `undici`, `ws` and
 * the Redis client, which no hook loads; a custom policy that calls a web service uses Effect's `FetchHttpClient`.
 */
export * as NodeChildProcessSpawner from '@effect/platform-node/NodeChildProcessSpawner';

export * as NodeCrypto from '@effect/platform-node/NodeCrypto';

export * as NodeFileSystem from '@effect/platform-node/NodeFileSystem';

export * as NodePath from '@effect/platform-node/NodePath';

export * as NodeRuntime from '@effect/platform-node/NodeRuntime';

export * as NodeServices from '@effect/platform-node/NodeServices';

export * as NodeSink from '@effect/platform-node/NodeSink';

export * as NodeStdio from '@effect/platform-node/NodeStdio';

export * as NodeStream from '@effect/platform-node/NodeStream';

export * as NodeTerminal from '@effect/platform-node/NodeTerminal';
