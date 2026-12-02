import { assert, describe, it } from '@effect/vitest';
import { ProviderUnavailable, SnapshotProviderError } from '@microeinhundert/studio-image-search/shared/model/snapshot-failures.ts';
import { answerAlways } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, Effect, Layer, Schema } from 'effect';

import { ReferencePreviews } from '#src/features/drafts/model/reference-preview.ts';
import { scriptedSnapshotSearch } from '#tests/helpers/scripted-snapshot-provider.ts';
import { detailUnder, lastPage, snapshotToolStudio } from '#tests/helpers/snapshot-tools.ts';

/**
 * Fields of the structured error log a defective tool call writes: the only error line, with the tool's name.
 */
const ToolErrorLog = Schema.Struct({
  annotations: Schema.Struct({
    errorType: Schema.Literal('TypeError'),
    requestId: Schema.String,
    tool: Schema.Literals(['snapshot_search', 'snapshot_inspect']),
  }),
  message: Schema.Literal('studio_request_defect'),
});

/**
 * The error lines of a defective tool call: exactly one structured defect report.
 */
const decodeToolErrorLines = Schema.decodeUnknownEffect(Schema.Tuple([Schema.fromJsonString(ToolErrorLog)]));

describe('Failures of the snapshot tools', () => {
  it.live('reports a provider that could not answer as a failure that names it', () => {
    return Effect.gen(function* () {
      const search = scriptedSnapshotSearch();

      answerAlways(search, () => {
        return Effect.fail(
          SnapshotProviderError.make({
            message: 'Wikimedia Commons could not be reached',
            provider: 'commons',
            reason: ProviderUnavailable.make(),
          }),
        );
      });

      const fixture = yield* snapshotToolStudio({
        details: [],
        search: search.run,
      });

      const failure = yield* fixture.toolError('snapshot_search');

      assert.include(failure.message, 'Wikimedia Commons could not be reached');
    });
  });

  it.live('fails a snapshot the provider does not hold as not found, naming it, and attaches nothing', () => {
    return Effect.gen(function* () {
      const fixture = yield* snapshotToolStudio({
        details: [],
        search: () => {
          return lastPage([]);
        },
      });

      const draft = yield* fixture.tool('compose_create');

      const failure = yield* fixture.toolError('compose_attach_snapshot', {
        draftId: draft.id,
        snapshotId: 'commons:999',
      });

      assert.include(failure.message, 'commons:999');
    });
  });

  it.live('refuses a malformed snapshot ID with a message that names it', () => {
    return Effect.gen(function* () {
      const fixture = yield* snapshotToolStudio({
        details: [],
        search: () => {
          return lastPage([]);
        },
      });

      const draft = yield* fixture.tool('compose_create');

      const failure = yield* fixture.toolError('compose_attach_snapshot', {
        draftId: draft.id,
        snapshotId: 'not a snapshot',
      });

      assert.include(failure.message, 'not a snapshot');
    });
  });

  it.live('reports a defect of the preview renderer on the image tool path with the request ID only', () => {
    return Effect.gen(function* () {
      const fixture = yield* snapshotToolStudio(
        {
          details: [detailUnder(1, 'cc-by')],
          search: () => {
            return lastPage([]);
          },
        },
        Layer.succeed(
          ReferencePreviews,
          ReferencePreviews.of({
            render: () => {
              return Effect.die(new TypeError('https://private.example/path?secret=key'));
            },
          }),
        ),
      );

      const failure = yield* fixture.toolError('snapshot_inspect', {
        ids: ['commons:1'],
      });

      const [record] = yield* Effect.flatMap(fixture.loggedLines('error'), decodeToolErrorLines);
      const lines = yield* fixture.everyLoggedLine;

      assert.strictEqual(failure.message, `Studio request failed (request id ${record.annotations.requestId})`);
      assert.strictEqual(record.annotations.tool, 'snapshot_inspect');
      assert.notMatch(Array.join(lines, '\n'), /secret|private\.example/u);
    });
  });

  it.live('reports a defect without its message or stack and answers with the request ID only', () => {
    return Effect.gen(function* () {
      const search = scriptedSnapshotSearch();

      answerAlways(search, () => {
        return Effect.die(new TypeError('https://private.example/path?secret=key'));
      });

      const fixture = yield* snapshotToolStudio({
        details: [],
        search: search.run,
      });

      const failure = yield* fixture.toolError('snapshot_search');
      const [record] = yield* Effect.flatMap(fixture.loggedLines('error'), decodeToolErrorLines);
      const lines = yield* fixture.everyLoggedLine;

      assert.strictEqual(failure.message, `Studio request failed (request id ${record.annotations.requestId})`);
      assert.notMatch(Array.join(lines, '\n'), /secret|private\.example/u);
    });
  });
});
