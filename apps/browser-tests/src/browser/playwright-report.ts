import { Array, Schema } from 'effect';

/**
 * A file Playwright attached to a test: a recording, a screenshot or a note. Only files on disk carry a path.
 */
const AttachmentSchema = Schema.Struct({ name: Schema.String, path: Schema.optionalKey(Schema.String) });

/**
 * One run of a test: how it ended, the files Playwright kept and, when it failed, why.
 */
const TestResultSchema = Schema.Struct({
  attachments: Schema.Array(AttachmentSchema),
  error: Schema.optionalKey(Schema.Struct({ message: Schema.optionalKey(Schema.String) })),
  status: Schema.Literals(['passed', 'failed', 'timedOut', 'skipped', 'interrupted']),
});

/**
 * One run of a test.
 */
export type TestResult = typeof TestResultSchema.Type;

/**
 * A group of tests in Playwright's report: a file or a `describe` block.
 */
interface Suite {
  readonly specs: readonly { readonly tests: readonly { readonly results: readonly TestResult[] }[] }[];
  readonly suites?: readonly Suite[];
}

/**
 * A group of tests, which may hold further groups.
 */
const SuiteSchema: Schema.Codec<Suite> = Schema.Struct({
  specs: Schema.Array(Schema.Struct({ tests: Schema.Array(Schema.Struct({ results: Schema.Array(TestResultSchema) })) })),
  suites: Schema.optionalKey(
    Schema.Array(
      Schema.suspend(() => {
        return SuiteSchema;
      }),
    ),
  ),
});

/**
 * The part of Playwright's JSON report the CLI reads, as the text of the report file.
 */
export const PlaywrightReportSchema = Schema.fromJsonString(Schema.Struct({ suites: Schema.Array(SuiteSchema) }));

/**
 * Every test run of a group and of the groups inside it.
 */
const suiteResults = (suite: Suite): readonly TestResult[] => {
  const own = Array.flatMap(suite.specs, (spec) => {
    return Array.flatMap(spec.tests, (test) => {
      return test.results;
    });
  });

  return [...own, ...Array.flatMap(suite.suites ?? [], suiteResults)];
};

/**
 * Every test run of a report, in the order the tests ran.
 */
export const reportResults = (report: typeof PlaywrightReportSchema.Type) => {
  return Array.flatMap(report.suites, suiteResults);
};
