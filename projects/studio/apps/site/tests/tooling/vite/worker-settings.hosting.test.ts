import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path, Record, Schema } from 'effect';

import { WORKER_BINDINGS } from '#tooling/vite/worker-settings.ts';

/**
 * The bindings `.openai/hosting.json` declares: the name of the D1 database and of the R2 bucket in the Worker's
 * environment.
 */
const HostingBindingsSchema = Schema.Struct({
  d1: Schema.String,
  r2: Schema.String,
});

/**
 * Decodes the text of the hosting manifest to its bindings.
 */
const decodeHostingBindings = Schema.decodeEffect(Schema.fromJsonString(HostingBindingsSchema));

/**
 * The bindings of `WORKER_BINDINGS`, each type with the name its binding has in the environment.
 */
const workerBindingNames: Record.ReadonlyRecord<string, string> = Record.fromEntries(
  Array.map(Record.toEntries(WORKER_BINDINGS), ([name, binding]) => {
    return [binding.type, name] as const;
  }),
);

/**
 * The bindings the hosting manifest declares.
 */
const hostingBindings = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const manifest = yield* fileSystem.readFileString(path.resolve(import.meta.dirname, '..', '..', '..', '.openai', 'hosting.json'));

  return yield* decodeHostingBindings(manifest);
});

layer(NodeServices.layer)('The Worker bindings of the dev server', (it) => {
  it.effect('are the bindings the hosting manifest declares, by type and name', () => {
    return Effect.gen(function* () {
      const hosting = yield* hostingBindings;

      assert.deepStrictEqual(workerBindingNames, hosting);
    });
  });
});
