import { NodeHttpClient, NodeRuntime, NodeServices } from '@effect/platform-node';
import { Array, Console, Effect, Option, String } from 'effect';
import { Command, Flag } from 'effect/cli';

import { copySiteR2Records, migrateSite, siteMigrationStatus, siteR2RecordDeletion, type SiteTarget } from '#scripts/database/operator-endpoints.ts';
import { OperatorRequestFailed } from '#scripts/database/operator-request-failed.ts';
import { copyReportLines } from '#src/app/r2-copy/model/r2-copy-report.ts';
import { deletionReportLines } from '#src/app/r2-copy/model/r2-deletion-report.ts';
import { incompleteDeletion, totalRecords, unapprovedDeletion } from '#src/app/r2-copy/model/r2-record-deletion.ts';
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
    return `${state} ${String.padStart(MIGRATION_ID_DIGITS, '0')(`${migration.id}`)} ${migration.name}`;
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
 * `studio-db copy-r2`: copies the R2 records of the targeted Site into its database page by page, then prints the
 * records copied per type and every record it could not convert; an interrupted run resumes, and a run after the copy
 * finished changes nothing.
 */
const copyR2Command = Command.make(
  'copy-r2',
  {
    target: targetFlag,
  },
  Effect.fn('copyR2')(function* ({ target }) {
    const progress = yield* copySiteR2Records(target);

    yield* printLines(copyReportLines(progress));
  }),
).pipe(Command.withDescription('Copy the R2 records of the Site into its database, resuming an interrupted copy'));

/**
 * Fails with the given reason, or succeeds when there is none.
 */
const failWith = (reason: Option.Option<string>) => {
  return Option.match(reason, {
    onNone: () => {
      return Effect.void;
    },
    onSome: (message) => {
      return Effect.fail(
        OperatorRequestFailed.make({
          message,
        }),
      );
    },
  });
};

/**
 * `studio-db delete-r2-records`: lists the R2 JSON records of the targeted Site and prints their counts by kind and a
 * sample of keys. With `--delete` it deletes them, only when the dry run it runs first matches `--expected-total`, and
 * then lists again, prints how many remain and fails unless it deleted exactly the approved total and none remain.
 * Image keys are never listed or deleted.
 */
const deleteR2RecordsCommand = Command.make(
  'delete-r2-records',
  {
    deletes: Flag.Boolean('delete').pipe(Flag.withDefault(false), Flag.withDescription('Delete the listed records instead of only listing them')),
    expectedTotal: Flag.Int('expected-total').pipe(Flag.withDescription('The record total of the approved dry run; --delete refuses any other'), Flag.optional),
    target: targetFlag,
  },
  Effect.fn('deleteR2Records')(function* ({ deletes, expectedTotal, target }) {
    const dryRun = yield* siteR2RecordDeletion(target, 'dry-run');
    yield* printLines(deletionReportLines(dryRun, 'matched'));

    if (!deletes) {
      return;
    }

    yield* failWith(unapprovedDeletion(dryRun, expectedTotal));
    const deleted = yield* siteR2RecordDeletion(target, 'delete');
    yield* printLines(deletionReportLines(deleted, 'deleted'));
    const remaining = yield* siteR2RecordDeletion(target, 'dry-run');
    yield* Console.log(`remaining total: ${totalRecords(remaining.counts)}`);
    yield* failWith(incompleteDeletion(dryRun, deleted, remaining));
  }),
).pipe(Command.withDescription('List the R2 JSON records of the Site, or delete them after an approved dry run'));

/**
 * The `studio-db` command line.
 */
const studioDb = Command.make('studio-db').pipe(
  Command.withDescription('Migrates the Site database, copies its R2 records and deletes them through its operator endpoints'),
  Command.withSubcommands([migrateCommand, statusCommand, copyR2Command, deleteR2RecordsCommand]),
);

NodeRuntime.runMain(
  Command.run(studioDb, {
    version: '1.0.0',
  }).pipe(Effect.provide([NodeServices.layer, NodeHttpClient.layerUndici])),
);
