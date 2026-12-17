import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { structuredLogs, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Layer, Path, pipe, Schema, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { appendUnresolved } from '#src/features/hook/api/unresolved-log.ts';
import { SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type UnresolvedEntry, UnresolvedEntrySchema } from '#src/features/hook/model/unresolved-commands.ts';

/**
 * A log entry of a call the mode let through.
 */
const ENTRY: UnresolvedEntry = {
  command: 'echo x > "$(cat target.txt)"',
  cwd: '/work',
  mode: 'allow',
  outcome: 'allowed',
  policies: ['path-guard'],
  reason: 'harness-kit cannot tell what this command writes.',
  sessionId: SessionIdSchema.make('session-1'),
  time: '2026-12-17T10:00:00.000Z',
  unresolved: ['$(cat target.txt)'],
};

/**
 * Decodes one line of a log.
 */
const decodeEntry = Schema.decodeUnknownEffect(Schema.fromJsonString(UnresolvedEntrySchema));

/**
 * Reads the entries of a log, one JSON line each.
 */
const loggedEntries = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* fileSystem.readFileString(file);

  const lines = pipe(text, String.split('\n'), Array.filter(String.isNonEmpty));

  return yield* Effect.forEach(
    lines,
    (line) => {
      return decodeEntry(line);
    },
    {
      concurrency: 1,
    },
  );
});

// A test console per case, so each reads only what its own run printed.
layer(Layer.merge(NodeServices.layer, structuredLogs), {
  buildPerTest: true,
})('the log of unresolved commands', (it) => {
  it.effect('appends one JSON line per entry, creating its folder', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();
      const path = yield* Path.Path;
      const file = path.join(root, '.harness', 'unresolved-commands.jsonl');

      yield* appendUnresolved(file)(ENTRY);

      yield* appendUnresolved(file)({
        ...ENTRY,
        outcome: 'asked',
      });

      const entries = yield* loggedEntries(file);

      assert.deepStrictEqual(
        Array.map(entries, (entry) => {
          return entry.outcome;
        }),
        ['allowed', 'asked'],
      );
    });
  });

  it.effect('reports a failed write on standard error and in the debug log, and does not fail', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'taken/.keep': '',
      });

      const path = yield* Path.Path;
      const file = path.join(root, 'taken');

      yield* appendUnresolved(file)(ENTRY);

      const lines = yield* TestConsole.errorLines;

      assert.lengthOf(lines, 1);
      assert.include(Array.join(Array.map(lines, globalThis.String), '\n'), `harness-kit could not write the log of unresolved commands ${file}`);

      const logs = yield* TestConsole.logLines;

      assert.deepNestedInclude(logs[0], {
        'annotations.file': file,
        message: 'unresolved_log_failed',
      });
    });
  });
});
