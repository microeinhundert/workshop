/**
 * `@microeinhundert/kit-foundation/effect/platform-node`: the `@effect/platform-node` modules a tool exposes as its own
 * `./effect/platform-node` subpath, for a configuration or a custom entry, so it runs on the copy the tool has already
 * loaded.
 *
 * Only the modules of a local process: its runtime, file system, paths, standard I/O, terminal, streams, crypto and
 * child processes (`NodeServices` provides them as one layer). The package's HTTP server and client, sockets,
 * WebSockets, workers, cluster and Redis modules are left out, since a tool's bundle would otherwise carry `undici`,
 * `ws` and the Redis client, which a local tool never loads; a custom entry that calls a web service uses Effect's
 * `FetchHttpClient`.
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
