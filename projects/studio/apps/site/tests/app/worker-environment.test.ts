import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Option, Order, Path, pipe, String } from 'effect';

import type { Environment } from '#src/app/worker-environment.ts';

/**
 * The bindings of the {@link Environment}, which the hosting manifest declares and no `.env` sets.
 */
type Binding = 'BUCKET' | 'DB';

/**
 * Every setting of the {@link Environment}, in a table the compiler keeps exhaustive: a setting added to the
 * Environment fails the type check until it is listed here.
 */
const WORKER_SETTINGS = LookupTable.make<Exclude<keyof Environment, Binding>, true>({
  CREDENTIAL_ENCRYPTION_KEY: true,
  FLICKR_API_KEY: true,
  FLICKR_KEY_USE_CONFIRMED: true,
  MIGRATION_TOKEN: true,
  OPENVERSE_CLIENT_ID: true,
  OPENVERSE_CLIENT_SECRET: true,
  SENTRY_DSN: true,
  SENTRY_ENVIRONMENT: true,
  STUDIO_ORIGIN: true,
  WIKIMEDIA_USER_AGENT: true,
});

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
