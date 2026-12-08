import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Config, Effect, Match, Option, pipe, Record, Result, Schema, SchemaIssue, String, Tuple } from 'effect';
import type { StandardSchemaV1 } from 'effect/StandardSchema';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { type ManualInputs, ManualInputsSchema, manualRunEvent, manualRunProblems } from '#src/features/plan/model/manual-run.ts';
import { RunEventRefused } from '#src/features/plan/model/plan-failures.ts';
import { type ReleaseEvent, ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';

/**
 * Decodes a manual run's inputs from what the job's environment holds.
 */
const decodeManualInputs = Schema.decodeUnknownEffect(ManualInputsSchema);

/**
 * Flattens a decoding issue into its entries, each with the path of the key it is about.
 */
const formatIssue = SchemaIssue.makeFormatterStandardSchemaV1();

/**
 * The event's key of an input of a manual run.
 */
type InputKey = keyof typeof ManualInputsSchema.fields;

/**
 * An input of a manual run: its name in the workflow, the environment variable the reusable workflow sets it in, and
 * the form it takes.
 */
interface ManualInput {
  readonly form: string;
  readonly name: string;
  readonly variable: string;
}

/**
 * The inputs of a manual run, by the event's key.
 */
const MANUAL_INPUTS = LookupTable.make<InputKey, ManualInput>({
  dryRun: {
    form: '`true` or `false`',
    name: 'dry-run',
    variable: 'RELEASE_KIT_DRY_RUN',
  },
  lane: {
    form: 'the name of a lane of the configuration, such as prod',
    name: 'lane',
    variable: 'RELEASE_KIT_LANE',
  },
  reject: {
    form: '<package>@<version>, such as @acme/widgets@1.2.0',
    name: 'reject',
    variable: 'RELEASE_KIT_REJECT',
  },
  target: {
    form: 'the package name of a target, such as @acme/widgets',
    name: 'target',
    variable: 'RELEASE_KIT_TARGET',
  },
  version: {
    form: 'a semantic version, such as 1.2.0',
    name: 'version',
    variable: 'RELEASE_KIT_VERSION',
  },
});

/**
 * An input's value as the job's environment holds it.
 */
type InputValue = boolean | string;

/**
 * An optional variable of the job's environment, none where it is unset or empty (as a workflow passes an input left
 * blank).
 */
const optionalVariable = (name: string) => {
  return Config.option(Config.String(name)).pipe(
    Effect.map(Option.filter(String.isNonEmpty)),
    // An optional string read from the environment has no value it refuses; only a broken provider fails it.
    Effect.orDie,
  );
};

/**
 * An input's value as the event's Schema takes it: a ticked `dry-run` is `true` and an unticked one absent; any other
 * value is kept as it is, for the decoding to refuse.
 */
const inputValue = (key: InputKey, text: string): Option.Option<InputValue> => {
  if (key !== 'dryRun') {
    return Option.some(text);
  }

  return Match.value(text).pipe(
    Match.when('true', () => {
      return Option.some<InputValue>(true);
    }),
    Match.when('false', () => {
      return Option.none<InputValue>();
    }),
    Match.orElse(Option.some<InputValue>),
  );
};

/**
 * One input as the job's environment holds it, none where it is absent.
 */
const readInput = ([key, input]: readonly [InputKey, ManualInput]) => {
  return Effect.map(optionalVariable(input.variable), (text) => {
    return pipe(
      text,
      Option.flatMap((value) => {
        return inputValue(key, value);
      }),
      Option.map((value) => {
        return Tuple.make(key, value);
      }),
    );
  });
};

/**
 * A manual run's inputs as the job's environment holds them, by the event's key, the absent ones left out.
 */
const manualInputs = Effect.map(
  Effect.forEach(MANUAL_INPUTS.toEntries(), readInput, {
    concurrency: 1,
  }),
  (read): { readonly [Key in string]: InputValue } => {
    return Record.fromEntries(Array.getSomes(read));
  },
);

/**
 * The input a decoding issue's entry is about, by the event's key; an entry about no input is dropped.
 */
const requireInput = (entry: StandardSchemaV1.Issue) => {
  const segment = entry.path?.[0];

  if (!MANUAL_INPUTS.isKey(segment)) {
    return Result.failVoid;
  }

  return Result.succeed(segment);
};

/**
 * The refusal of a manual run's malformed inputs, naming each one with its value and the form it takes.
 */
const malformedInputs = (inputs: { readonly [Key in string]: InputValue }, issue: SchemaIssue.Issue) => {
  const named = pipe(formatIssue(issue).issues, Array.filterMap(requireInput), Array.dedupe);

  const sentences = Array.map(named, (key) => {
    const input = MANUAL_INPUTS.get(key);

    return `The manual run's \`${input.name}\` input is \`${inputs[key]}\`, which is not ${input.form}.`;
  });

  const fixes = Array.map(named, (key) => {
    const input = MANUAL_INPUTS.get(key);

    return `with \`${input.name}\` as ${input.form}`;
  });

  return RunEventRefused.make({
    fix: `Run the workflow again ${Array.join(fixes, ', and ')}.`,
    message: Array.match(sentences, {
      onEmpty: () => {
        return `The manual run's inputs cannot be read: ${SchemaIssue.makeFormatterDefault()(issue)}`;
      },
      onNonEmpty: Array.join(' '),
    }),
  });
};

/**
 * Fails a manual run whose inputs do not fit together ({@link manualRunProblems}).
 */
const refuseProblems = (config: ReleaseConfig, inputs: ManualInputs) => {
  return Array.match(manualRunProblems(inputs), {
    onEmpty: () => {
      return Effect.succeed(inputs);
    },
    onNonEmpty: (problems) => {
      return Effect.fail(
        RunEventRefused.make({
          fix: 'Run the workflow again with inputs that fit together: `target`, `version` and `lane` together or none of them, or `reject` alone, each but `reject` with or without `dry-run`.',
          message: `release-kit cannot run ${config.name} with these manual run inputs: ${Array.join(problems, ' ')}`,
        }),
      );
    },
  });
};

/**
 * A manual run on a branch, its inputs decoded with the Schemas the event holds them with and checked to fit together.
 */
const manualRun = Effect.fn('manualRun')(function* (config: ReleaseConfig, branch: string) {
  const inputs = yield* manualInputs;

  const decoded = yield* decodeManualInputs(inputs).pipe(
    Effect.mapError((error) => {
      return malformedInputs(inputs, error.issue);
    }),
  );

  const fitting = yield* refuseProblems(config, decoded);

  return manualRunEvent(branch, fitting);
});

/**
 * The event GitHub Actions names, on a branch; an event release-kit does not take is refused.
 */
const eventNamed = (config: ReleaseConfig, name: string, branch: string): Effect.Effect<ReleaseEvent, RunEventRefused> => {
  return Match.value(name).pipe(
    Match.when('push', () => {
      return Effect.succeed(
        ReleaseEventSchema.cases.push.make({
          branch,
        }),
      );
    }),
    Match.when('workflow_dispatch', () => {
      return manualRun(config, branch);
    }),
    Match.orElse(() => {
      return Effect.fail(
        RunEventRefused.make({
          fix: 'Start release-kit from a push or a manual run (`workflow_dispatch`) of the thin workflow.',
          message: `release-kit does not release on a \`${name}\` event.`,
        }),
      );
    }),
  );
};

/**
 * The event that started the run, from the job's environment: GitHub Actions' event name (`GITHUB_EVENT_NAME`, a
 * `push` or a manual run's `workflow_dispatch`) and branch (`GITHUB_REF_NAME`), and a manual run's inputs, which the
 * reusable workflow sets as `RELEASE_KIT_TARGET`, `RELEASE_KIT_VERSION`, `RELEASE_KIT_LANE`, `RELEASE_KIT_REJECT` and
 * `RELEASE_KIT_DRY_RUN`. The inputs are decoded with the event's Schema and checked to fit together
 * ({@link manualRunProblems}); a malformed input or a combination that does not fit together fails, naming each input,
 * before any stage acts.
 */
export const runEvent = Effect.fn('runEvent')(function* (config: ReleaseConfig) {
  const name = yield* optionalVariable('GITHUB_EVENT_NAME');
  const branch = yield* optionalVariable('GITHUB_REF_NAME');

  if (Option.isNone(name) || Option.isNone(branch)) {
    return yield* RunEventRefused.make({
      fix: 'Run release-kit in a job of the reusable workflow, or set GITHUB_EVENT_NAME (`push` or `workflow_dispatch`) and GITHUB_REF_NAME (the branch).',
      message: 'release-kit cannot tell what started the run: GITHUB_EVENT_NAME and GITHUB_REF_NAME are not both set.',
    });
  }

  return yield* eventNamed(config, name.value, branch.value);
});
