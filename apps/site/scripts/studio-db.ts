import { NodeHttpClient, NodeRuntime, NodeServices } from '@effect/platform-node';
import { Array, Console, Effect, pipe, String } from 'effect';
import { Command, Flag } from 'effect/cli';

import { migrateSite, siteMigrationStatus, type SiteTarget } from '#scripts/database/operator-endpoints.ts';
import type { Migration, MigrationStatus } from '#src/shared/model/schema-migrations.ts';

/**
 * Digits a migration number is printed with.
 */
const MIGRATION_ID_DIGITS = 4;

/**
 * Which Site a command addresses: `--target local` (the `vp dev` preview, the default) or `--target hosted`.
 */
const targetFlag = Flag.Literals('target', ['local', 'hosted']).pipe(Flag.withDescription('The Site to address: the local `vp dev` preview or the hosted Site'), Flag.withDefault<SiteTarget>('local'));

/**
 * One printed line of a migration in the given state.
 */
const migrationLine = (state: string) => {
  return (migration: Migration) => {
    return `${state} ${pipe(`${migration.id}`, String.padStart(MIGRATION_ID_DIGITS, '0'))} ${migration.name}`;
  };
};

/**
 * Prints each line in order.
 */
const printLines = (lines: readonly string[]) => {
  return Effect.forEach(
    lines,
    (line) => {
      return Console.log(line);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
};

/**
 * Prints each applied and each pending migration of a status.
 */
const printStatus = (status: MigrationStatus) => {
  return printLines([...Array.map(status.applied, migrationLine('applied')), ...Array.map(status.pending, migrationLine('pending'))]);
};

/**
 * `studio-db migrate`: applies the pending migrations of the targeted Site; re-running it changes nothing.
 */
const migrateCommand = Command.make(
  'migrate',
  {
    target: targetFlag,
  },
  Effect.fn('migrate')(function* ({ target }) {
    const status = yield* migrateSite(target);

    yield* printStatus(status);
  }),
).pipe(Command.withDescription('Apply the pending schema migrations of the Site'));

/**
 * `studio-db status`: lists the applied and pending migrations of the targeted Site.
 */
const statusCommand = Command.make(
  'status',
  {
    target: targetFlag,
  },
  Effect.fn('status')(function* ({ target }) {
    const status = yield* siteMigrationStatus(target);

    yield* printStatus(status);
  }),
).pipe(Command.withDescription('List the applied and pending schema migrations of the Site'));

/**
 * The `studio-db` command line.
 */
const studioDb = Command.make('studio-db').pipe(Command.withDescription('Migrates the Site database through its operator endpoints'), Command.withSubcommands([migrateCommand, statusCommand]));

NodeRuntime.runMain(
  Command.run(studioDb, {
    version: '1.0.0',
  }).pipe(Effect.provide([NodeServices.layer, NodeHttpClient.layerUndici])),
);
