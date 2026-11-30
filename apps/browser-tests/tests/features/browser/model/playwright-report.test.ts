import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Schema, Struct } from 'effect';

import { PlaywrightReportSchema, reportedRun } from '#src/features/browser/model/playwright-report.ts';

/**
 * Reads a report file.
 */
const decodeReport = Schema.decodeEffect(PlaywrightReportSchema);

/**
 * Writes a report as Playwright's JSON reporter does.
 */
const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

/**
 * One test run in Playwright's report, with fields the CLI does not read.
 */
const run = (status: string) => {
  return {
    attachments: [],
    duration: 12,
    retry: 0,
    status,
  };
};

/**
 * A group with one test that ran once.
 */
const group = (status: string, suites: readonly unknown[] = []) => {
  return {
    file: 'case.spec.ts',
    specs: [
      {
        tests: [
          {
            results: [run(status)],
          },
        ],
        title: 'case',
      },
    ],
    suites,
    title: 'case.spec.ts',
  };
};

describe('Playwright report', () => {
  it.effect('lists the test runs of a file', () => {
    return Effect.gen(function* () {
      const text = yield* encodeJson({
        config: {},
        suites: [group('passed')],
      });

      const report = yield* decodeReport(text);

      assert.deepStrictEqual(Array.map(reportedRun(report).results, Struct.get('status')), ['passed']);
    });
  });

  it.effect('reads the steps of a test run with their errors, inner steps included', () => {
    return Effect.gen(function* () {
      const text = yield* encodeJson({
        suites: [
          {
            specs: [
              {
                tests: [
                  {
                    results: [
                      {
                        ...run('timedOut'),
                        steps: [
                          {
                            duration: 5,
                            error: {
                              message: 'Step timeout',
                            },
                            steps: [
                              {
                                title: 'inner',
                              },
                            ],
                            title: 'outer',
                          },
                        ],
                      },
                    ],
                  },
                ],
                title: 'case',
              },
            ],
          },
        ],
      });

      const report = yield* decodeReport(text);

      assert.deepStrictEqual(reportedRun(report).results[0]?.steps, [
        {
          error: {
            message: 'Step timeout',
          },
          steps: [
            {
              title: 'inner',
            },
          ],
          title: 'outer',
        },
      ]);
    });
  });

  it.effect('names each test run by the title of its test', () => {
    return Effect.gen(function* () {
      const text = yield* encodeJson({
        suites: [group('passed')],
      });

      const report = yield* decodeReport(text);

      assert.deepStrictEqual(Array.map(reportedRun(report).results, Struct.get('title')), ['case']);
    });
  });

  it.effect('lists the test runs of nested describe blocks after those of their file', () => {
    return Effect.gen(function* () {
      const text = yield* encodeJson({
        suites: [group('passed', [group('failed', [group('timedOut')])])],
      });

      const report = yield* decodeReport(text);

      assert.deepStrictEqual(Array.map(reportedRun(report).results, Struct.get('status')), ['passed', 'failed', 'timedOut']);
    });
  });

  it.effect('lists the errors Playwright reported outside any test', () => {
    return Effect.gen(function* () {
      const text = yield* encodeJson({
        errors: [
          {
            message: 'SyntaxError: Unexpected token',
          },
          {
            stack: 'no message',
          },
        ],
        suites: [],
      });

      const report = yield* decodeReport(text);

      assert.deepStrictEqual(reportedRun(report), {
        errors: ['SyntaxError: Unexpected token'],
        results: [],
      });
    });
  });

  it.effect('rejects a report with an unknown status', () => {
    return Effect.gen(function* () {
      const text = yield* encodeJson({
        suites: [group('exploded')],
      });

      const failure = yield* Effect.flip(decodeReport(text));

      assert.strictEqual(failure._tag, 'SchemaError');
    });
  });
});
