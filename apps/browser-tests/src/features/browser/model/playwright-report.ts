import { Array, Option, Schema } from 'effect';

/**
 * A file Playwright attached to a test: a recording, a screenshot or a note. Only files on disk carry a path.
 */
const AttachmentSchema = Schema.Struct({
  name: Schema.String,
  path: Schema.optionalKey(Schema.String),
});

/**
 * A step of a test (`test.step`) in Playwright's report: its title, the error it ended with and the steps inside it.
 */
export interface ReportedStep {
  readonly error?: {
    readonly message?: string;
  };
  readonly steps?: readonly ReportedStep[];
  readonly title: string;
}

/**
 * A step of a test, which may hold further steps.
 */
const StepSchema: Schema.Codec<ReportedStep> = Schema.Struct({
  error: Schema.optionalKey(
    Schema.Struct({
      message: Schema.optionalKey(Schema.String),
    }),
  ),
  steps: Schema.suspend(() => {
    return StepSchema;
  }).pipe(Schema.Array, Schema.optionalKey),
  title: Schema.String,
});

/**
 * One run of a test as Playwright reports it: how it ended, the files it kept, the steps it took and, when it failed,
 * why.
 */
const TestResultSchema = Schema.Struct({
  attachments: Schema.Array(AttachmentSchema),
  error: Schema.optionalKey(
    Schema.Struct({
      message: Schema.optionalKey(Schema.String),
    }),
  ),
  status: Schema.Literals(['passed', 'failed', 'timedOut', 'skipped', 'interrupted']),
  steps: StepSchema.pipe(Schema.Array, Schema.optionalKey),
});

/**
 * One run of a test, named by the title of its test, which the report keeps on the spec and {@link reportedRun} puts
 * on each run.
 */
export type TestResult = typeof TestResultSchema.Type & {
  readonly title: string;
};

/**
 * A group of tests in Playwright's report: a file or a `describe` block.
 */
interface Suite {
  readonly specs: readonly {
    readonly tests: readonly {
      readonly results: readonly (typeof TestResultSchema.Type)[];
    }[];
    readonly title: string;
  }[];
  readonly suites?: readonly Suite[];
}

/**
 * A group of tests, which may hold further groups.
 */
const SuiteSchema: Schema.Codec<Suite> = Schema.Struct({
  specs: Schema.Array(
    Schema.Struct({
      tests: Schema.Array(
        Schema.Struct({
          results: Schema.Array(TestResultSchema),
        }),
      ),
      title: Schema.String,
    }),
  ),
  suites: Schema.suspend(() => {
    return SuiteSchema;
  }).pipe(Schema.Array, Schema.optionalKey),
});

/**
 * An error Playwright reports outside any test, such as a spec file that does not load.
 */
const ReportErrorSchema = Schema.Struct({
  message: Schema.optionalKey(Schema.String),
});

/**
 * The part of Playwright's JSON report the CLI reads, as the text of the report file.
 */
export const PlaywrightReportSchema = Schema.fromJsonString(
  Schema.Struct({
    errors: ReportErrorSchema.pipe(Schema.Array, Schema.optionalKey),
    suites: Schema.Array(SuiteSchema),
  }),
);

/**
 * What a run of a spec reported: the errors outside any test, and every test run in the order the tests ran.
 */
export interface ReportedRun {
  readonly errors: readonly string[];
  readonly results: readonly TestResult[];
}

/**
 * Every test run of a group and of the groups inside it.
 */
const suiteResults = (suite: Suite): readonly TestResult[] => {
  const own = Array.flatMap(suite.specs, (spec) => {
    return Array.flatMap(spec.tests, (test) => {
      return Array.map(test.results, (result) => {
        return {
          ...result,
          title: spec.title,
        };
      });
    });
  });

  return [...own, ...Array.flatMap(suite.suites ?? [], suiteResults)];
};

/**
 * What a report says about the run of a spec: its errors outside any test, with their messages, and every test run.
 */
export const reportedRun = (report: typeof PlaywrightReportSchema.Type): ReportedRun => {
  const errors = Array.flatMap(report.errors ?? [], (reported) => {
    return Option.toArray(Option.fromUndefinedOr(reported.message));
  });

  return {
    errors,
    results: Array.flatMap(report.suites, suiteResults),
  };
};
