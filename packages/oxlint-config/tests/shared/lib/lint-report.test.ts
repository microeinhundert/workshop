import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { decodeReport, hitsOf, parseErrorsOf } from '#src/shared/lib/lint-report.ts';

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

  it.effect('lists only the diagnostics of the asked rule, with the position of the first label', () => {
    return Effect.gen(function* () {
      const report = yield* decodeReport(REPORT);

      assert.deepStrictEqual(hitsOf('site', report.diagnostics, 'studio(no-throw)'), ['site/src/good.ts:9:3 A thrown exception escapes.']);
      assert.deepStrictEqual(hitsOf('site', report.diagnostics, 'studio(other)'), ['site/src/other.ts:1:1 Other.']);
    });
  });
});
