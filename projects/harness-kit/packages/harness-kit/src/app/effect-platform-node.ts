/**
 * `@microeinhundert/harness-kit/effect/platform-node`: the `@effect/platform-node` modules the kit is built and bundled
 * with, for a configuration or a custom policy, so it runs on the copy the command line has already loaded.
 *
 * Only the modules of a local process: its runtime, file system, paths, standard I/O, terminal, streams, crypto and
 * child processes (`NodeServices` provides them as one layer). The package's HTTP server and client, sockets,
 * WebSockets, workers, cluster and Redis modules are left out, since the bundle would otherwise carry `undici`, `ws`
 * and the Redis client, which no hook loads; a custom policy that calls a web service uses Effect's `FetchHttpClient`.
 * The list is the one every configurable kit of the repository exposes,
 * `@microeinhundert/kit-foundation/effect/platform-node`.
 */
export * from '@microeinhundert/kit-foundation/effect/platform-node';
