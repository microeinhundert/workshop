import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { LintRunFailed } from '#src/shared/lib/lint-report-failures.ts';
import { decodeReport, hitsOf, parseErrorsOf, readHits } from '#src/shared/lib/lint-report.ts';

/**
 * Oxlint's report of a file it could not parse (`oxlint --format json` on `const = ;`): one diagnostic with no `code`,
 * and a rule's diagnostic of another file.
 */
const REPORT = `{
  "diagnostics": [
    {
      "message": "Unexpected token",
      "severity": "error",
      "filename": "src/bad.ts",
      "labels": [{ "span": { "offset": 6, "length": 1, "line": 1, "column": 7 } }]
    },
    {
      "message": "A thrown exception escapes.",
      "code": "studio(no-throw)",
      "filename": "src/good.ts",
      "labels": [{ "span": { "line": 9, "column": 3 } }]
    },
    {
      "message": "Other.",
      "code": "studio(other)",
      "filename": "src/other.ts",
      "labels": []
    }
  ],
  "number_of_files": 3
}`;

describe('the report of a lint run', () => {
  it.effect('decodes a report whose parse error carries no rule code', () => {
    return Effect.gen(function* () {
      const report = yield* decodeReport(REPORT);

      assert.lengthOf(report.diagnostics, 3);
    });
  });

  it.effect('names the file and message of a parse error, whatever rule was asked for', () => {
    return Effect.gen(function* () {
      const report = yield* decodeReport(REPORT);

      assert.deepStrictEqual(parseErrorsOf('site', report.diagnostics), ['site/src/bad.ts:1:7 Unexpected token']);
    });
  });

  it.effect('reads a file of a Windows report with forward slashes', () => {
    return Effect.gen(function* () {
      const report = yield* decodeReport(String.raw`{"diagnostics":[{"message":"M","code":"studio(r)","filename":"src\\lib\\a.ts","labels":[]}]}`);

      assert.deepStrictEqual(hitsOf('site', report.diagnostics, 'studio(r)'), ['site/src/lib/a.ts:1:1 M']);
    });
  });

  it.effect('fails with the decoding error when the report does not decode', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(readHits('site', 'not json', 'studio(no-throw)'));

      assert.instanceOf(failure, LintRunFailed);
      assert.include(failure.message, 'The lint run of site failed: its report did not decode');
      assert.include(failure.message, 'not json');
      assert.instanceOf(failure.cause, Schema.SchemaError);
    });
  });

  it.effect('fails with the diagnostics without a rule when the report holds a parse error', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(readHits('site', REPORT, 'studio(no-throw)'));

      assert.instanceOf(failure, LintRunFailed);
      assert.include(failure.message, 'a diagnostic without a rule (usually a parse error)');
      assert.include(failure.message, 'site/src/bad.ts:1:7 Unexpected token');
      assert.deepStrictEqual(failure.cause, [
        {
          filename: 'src/bad.ts',
          labels: [
            {
              span: {
                column: 7,
                line: 1,
              },
            },
          ],
          message: 'Unexpected token',
        },
      ]);
    });
  });

  it.effect('reads the hits of a report without a parse error', () => {
    return Effect.gen(function* () {
      const hits = yield* readHits('site', '{"diagnostics":[{"message":"M","code":"studio(r)","filename":"a.ts","labels":[]}]}', 'studio(r)');

      assert.deepStrictEqual(hits, ['site/a.ts:1:1 M']);
    });
  });

  it.effect('lists only the diagnostics of the asked rule, with the position of the first label', () => {
    return Effect.gen(function* () {
      const report = yield* decodeReport(REPORT);

      assert.deepStrictEqual(hitsOf('site', report.diagnostics, 'studio(no-throw)'), ['site/src/good.ts:9:3 A thrown exception escapes.']);
      assert.deepStrictEqual(hitsOf('site', report.diagnostics, 'studio(other)'), ['site/src/other.ts:1:1 Other.']);
    });
  });
});
