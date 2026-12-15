import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Option, Order, Path, pipe, String } from 'effect';

import { WORKER_SETTINGS } from '#tooling/vite/worker-settings.ts';

/**
 * The settings the `npm run db` CLI reads from `.env` beside the Worker's (`scripts/database/operator-endpoints.ts`).
 */
const OPERATOR_SETTINGS: readonly string[] = ['STUDIO_LOCAL_URL', 'STUDIO_SITE_URL', 'STUDIO_SITES_BYPASS_TOKEN'];

/**
 * A line of `.env.example` that assigns a setting, with the setting's name.
 */
const ASSIGNMENT = /^(?<name>[A-Z][A-Z0-9_]*)=/u;

/**
 * The names of the settings `.env.example` assigns, in file order.
 */
const exampleSettings = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const example = yield* fileSystem.readFileString(path.resolve(import.meta.dirname, '..', '..', '.env.example'));

  const names = Array.map(String.split(example, '\n'), (line) => {
    return pipe(
      String.match(line, ASSIGNMENT),
      Option.flatMapNullishOr((match) => {
        return match.groups?.name;
      }),
    );
  });

  return Array.getSomes(names);
});

layer(NodeServices.layer)('Worker environment', (it) => {
  it.effect('.env.example assigns every setting of the Worker and of the operator CLI, and no other', () => {
    return Effect.gen(function* () {
      const settings = yield* exampleSettings;

      assert.deepStrictEqual(
        Array.sort(settings, Order.String),
        Array.sort(
          [
            ...Array.map(WORKER_SETTINGS.toEntries(), ([setting]) => {
              return setting;
            }),
            ...OPERATOR_SETTINGS,
          ],
          Order.String,
        ),
      );
    });
  });
});
