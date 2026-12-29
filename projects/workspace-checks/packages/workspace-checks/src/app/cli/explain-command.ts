// @public-surface: part of workspace-checks's public surface, so a change here updates its docs in the same change.

import { answering } from '@microeinhundert/effect-kit';
import { Array, Console, Effect, Function, Number, pipe, Predicate, Schema, String } from 'effect';
import { Command } from 'effect/cli';

import { ChecksFlag, JsonFlag, RootFlag, type RunFlags } from '#src/app/cli/command-flags.ts';
import { counted, violationText } from '#src/app/cli/command-output.ts';
import { commandFailure, configuredRun } from '#src/app/cli/configured-run.ts';
import { explainChecks } from '#src/features/check/lib/check-explain.ts';
import { ChecksExplanationSchema, type ExplainedCheck } from '#src/features/check/model/check-explanation.ts';

/**
 * What `explain --json` prints: the configuration file, every Check that ran and the configured entries that did not.
 */
const ExplanationSchema = Schema.Struct({
  ...ChecksExplanationSchema.fields,
  config: Schema.String,
});

/**
 * An explanation as one JSON value.
 */
const encodeExplanation = Schema.encodeEffect(
  Schema.fromJsonString(ExplanationSchema, {
    space: 2,
  }),
);

/**
 * Options as one line of JSON.
 */
const encodeOptions = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

/**
 * Indents every line of a text by two spaces.
 */
const indented = (text: string) => {
  return pipe(
    text,
    String.split('\n'),
    Array.map((line) => {
      return String.concat('  ', line);
    }),
    Array.join('\n'),
  );
};

/**
 * What builds a Check, as `explain` prints it: its constructor and options, or that it is written in code.
 */
const builtBy = Effect.fnUntraced(function* (explained: ExplainedCheck) {
  if (Predicate.isUndefined(explained.use)) {
    return 'written in code';
  }

  const options = yield* Effect.orDie(encodeOptions(explained.options));

  return `${explained.use} ${options}`;
});

/**
 * A Check as `explain` prints it: its id, what builds it, how many
 * Violations it found and how long it took, then each Violation.
 */
const explainedText = Effect.fnUntraced(function* (explained: ExplainedCheck) {
  const by = yield* builtBy(explained);
  const head = `${explained.id} (${by}): ${counted(explained.violations.length, 'Violation')} in ${Number.round(explained.millis, 1)} ms`;

  const violations = Array.map(explained.violations, (violation) => {
    return indented(violationText(violation));
  });

  return Array.join([head, ...violations], '\n');
});

/**
 * The configured entries that did not run, as `explain` prints
 * them after the Checks that did; none when every entry ran.
 */
const notRunText = (ids: readonly string[]) => {
  return Array.match(ids, {
    onEmpty: Function.constant<readonly string[]>([]),
    onNonEmpty: (names) => {
      return [`Not run: ${Array.join(names, ', ')}`];
    },
  });
};

/**
 * The flags of `explain`.
 */
type ExplainFlags = RunFlags & {
  readonly json: boolean;
};

/**
 * Runs the configured Checks, or the ones `--check` names, and prints each with its entry
 * after `extend` (its constructor and decoded options), its Violations and its timing,
 * then the configured entries that did not run, comparing nothing with the baseline.
 */
const explain = Effect.fn('explain')(function* (flags: ExplainFlags) {
  const { config, file, options } = yield* configuredRun(flags);
  const { checks, notRun } = yield* explainChecks(config, options).pipe(Effect.mapError(commandFailure));

  if (flags.json) {
    const json = yield* Effect.orDie(
      encodeExplanation({
        checks,
        config: file,
        notRun,
      }),
    );

    return yield* Console.log(json);
  }

  const texts = yield* Effect.forEach(checks, explainedText, {
    concurrency: 1,
  });

  yield* Console.log(Array.join([`workspace-checks explain: ${counted(checks.length, 'Check')} of ${file}`, ...texts, ...notRunText(notRun)], '\n\n'));
}, answering);

/**
 * `explain`: what each Check finds, and how long it takes.
 */
export const explainCommand = Command.make(
  'explain',
  {
    checks: ChecksFlag,
    json: JsonFlag,
    root: RootFlag,
  },
  explain,
).pipe(Command.withDescription('Print the entries that run after `extend`, each with its constructor, decoded options, Violations and timing, and the entries `--check` left out, without comparing them with the baseline'));
