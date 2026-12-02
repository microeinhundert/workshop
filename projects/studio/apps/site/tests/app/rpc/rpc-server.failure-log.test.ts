import { assert, describe, it } from '@effect/vitest';
import { DEFAULT_SNAPSHOT_FILTERS } from '@microeinhundert/studio-image-search/shared/model/snapshot-filters.ts';
import { Effect, Schema } from 'effect';

import { studio } from '#tests/helpers/studio-fixture.ts';

/**
 * The warning a classified failure of an RPC call writes: the failure's tag and the attributes its class names.
 */
const FailureLog = Schema.Struct({
  annotations: Schema.Struct({
    failure: Schema.Literal('SnapshotSearchError'),
    provider: Schema.Literal('commons'),
    reason: Schema.Literal('ProviderNotConfigured'),
  }),
  message: Schema.Literal('studio_request_failure'),
});

/**
 * The warning lines of the call: exactly one failure report.
 */
const decodeWarningLines = Schema.decodeUnknownEffect(Schema.Tuple([Schema.fromJsonString(FailureLog)]));

describe('Studio RPC failure logs', () => {
  it.effect('logs a classified failure as a warning with its reason, and no defect', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const client = yield* fixture.rpc();

      const failure = yield* client
        .SearchSnapshots({
          filters: DEFAULT_SNAPSHOT_FILTERS,
        })
        .pipe(Effect.flip);

      const warnings = yield* Effect.flatMap(fixture.loggedLines('warn'), decodeWarningLines);
      const errors = yield* fixture.loggedLines('error');

      assert.deepStrictEqual([failure._tag, warnings.length, errors], ['SnapshotSearchError', 1, []]);
    });
  });
});
