import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option, Schema } from 'effect';

import { decodeReport, hitsOf, lintRunMessage, parseErrorsOf, readHits, withoutRule } from '#src/features/lint-runs/lib/lint-report.ts';
import { LintRunFailed } from '#src/features/lint-runs/lib/lint-run-failures.ts';

/**
 * Oxlint's report of a file it could not parse (`oxlint --format json` on `const = ;`):
 * one diagnostic with no `code`, and a rule's diagnostic of another file.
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
        "code": "house(no-throw)",
        "filename": "src/good.ts",
        "labels": [{ "span": { "line": 9, "column": 3 } }]
      },
      {
        "message": "Other.",
        "code": "house(other)",
        "filename": "src/other.ts",
        "labels": []
      }
    ],
    "number_of_files": 3
  }`;

/**
 * The linted package the reports come from: its package name, which a failure names,
 * and its folder from the repository root, which each report line starts with.
 */
const SITE = {
  folder: 'projects/acme/apps/site',
  name: '@acme/site',
};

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

      assert.deepStrictEqual(parseErrorsOf('site', withoutRule(report.diagnostics)), ['site/src/bad.ts:1:7 Unexpected token']);
    });
  });

  it('builds the message of a failed run with one prefix', () => {
    assert.strictEqual(lintRunMessage('site', 'detail'), 'The lint run of site failed: detail');
  });

  it.effect('reads a file of a Windows report with forward slashes', () => {
    return Effect.gen(function* () {
      const report = yield* decodeReport(String.raw`{"diagnostics":[{"message":"M","code":"house(r)","filename":"src\\lib\\a.ts","labels":[]}]}`);

      assert.deepStrictEqual(hitsOf('site', report.diagnostics, 'house(r)'), ['site/src/lib/a.ts:1:1 M']);
    });
  });

  it.effect('fails with the decoding error when the report does not decode', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(readHits(SITE, 'not json', ['house(no-throw)']));

      assert.instanceOf(failure, LintRunFailed);
      assert.include(failure.message, 'The lint run of @acme/site failed: its report did not decode');
      assert.include(failure.message, 'not json');
      assert.instanceOf(failure.cause, Schema.SchemaError);
    });
  });

  it.effect('fails with the diagnostics without a rule when the report holds a parse error', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(readHits(SITE, REPORT, ['house(no-throw)']));

      assert.instanceOf(failure, LintRunFailed);
      assert.include(failure.message, 'a diagnostic without a rule (usually a parse error)');
      assert.include(failure.message, 'projects/acme/apps/site/src/bad.ts:1:7 Unexpected token');
      assert.isUndefined(failure.cause);

      const diagnostics = failure.diagnostics ?? [];
      const first = Array.head(diagnostics);

      const labelColumn = first.pipe(
        Option.flatMap(({ labels }) => {
          return Array.head(labels);
        }),
        Option.map(({ span }) => {
          return span.column;
        }),
      );

      assert.lengthOf(diagnostics, 1);
      assert.deepStrictEqual(
        Option.map(first, ({ filename }) => {
          return filename;
        }),
        Option.some('src/bad.ts'),
      );
      assert.deepStrictEqual(
        Option.map(first, ({ message }) => {
          return message;
        }),
        Option.some('Unexpected token'),
      );
      assert.deepStrictEqual(labelColumn, Option.some(7));
    });
  });

  it.effect('reads the hits of a report without a parse error', () => {
    return Effect.gen(function* () {
      const hits = yield* readHits(SITE, '{"diagnostics":[{"message":"M","code":"house(r)","filename":"a.ts","labels":[]}]}', ['house(r)']);

      assert.deepStrictEqual(hits, {
        'house(r)': ['projects/acme/apps/site/a.ts:1:1 M'],
      });
    });
  });

  it.effect('reads the hits of several rules from one report, by rule, with none for a rule it does not hold', () => {
    return Effect.gen(function* () {
      const hits = yield* readHits(SITE, '{"diagnostics":[{"message":"M","code":"house(r)","filename":"a.ts","labels":[]},{"message":"N","code":"house(s)","filename":"b.ts","labels":[]}]}', ['house(s)', 'house(r)', 'house(t)']);

      assert.deepStrictEqual(hits, {
        'house(r)': ['projects/acme/apps/site/a.ts:1:1 M'],
        'house(s)': ['projects/acme/apps/site/b.ts:1:1 N'],
        'house(t)': [],
      });
    });
  });

  it.effect('lists only the diagnostics of the asked rule, with the position of the first label', () => {
    return Effect.gen(function* () {
      const report = yield* decodeReport(REPORT);

      assert.deepStrictEqual(hitsOf('site', report.diagnostics, 'house(no-throw)'), ['site/src/good.ts:9:3 A thrown exception escapes.']);
      assert.deepStrictEqual(hitsOf('site', report.diagnostics, 'house(other)'), ['site/src/other.ts:1:1 Other.']);
    });
  });
});
