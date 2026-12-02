import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { workspaceRoot } from '@microeinhundert/oxlint-config/workspace-root';
import { Array, Console, Effect, FileSystem, Path, Record, Schema } from 'effect';

import { dataFolder, RECORDED_VIOLATIONS_FILE, repositoryViolations } from '#src/features/structure/api/repository-violations.ts';
import { RecordedViolationsSchema, recordOf } from '#src/features/structure/lib/recorded-violations.ts';

/**
 * The record as JSON text, indented by two spaces.
 */
const encodeRecord = Schema.encodeEffect(
  Schema.fromJsonString(RecordedViolationsSchema, {
    space: 2,
  }),
);

/**
 * Writes the repository's current violations to `data/recorded-violations.json`, the record the repository checks
 * compare against. Run it (`npm run record`) after a step of the restructuring removes violations, and review the diff:
 * it only ever shrinks.
 */
const program = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* workspaceRoot(import.meta.dirname);
  const violations = yield* repositoryViolations(root);
  const record = recordOf(violations);
  const folder = yield* dataFolder();
  const text = yield* encodeRecord(record);

  yield* fileSystem.writeFileString(path.join(folder, RECORDED_VIOLATIONS_FILE), `${text}\n`);

  const counts = Array.map(Record.toEntries(record), ([check, subjects]) => {
    return `${check}: ${subjects.length}`;
  });

  yield* Console.log(`recorded ${violations.length} violations (${Array.join(counts, ', ')})`);
});

program.pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
