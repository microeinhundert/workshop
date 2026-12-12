import { AnswerRecord, failClosedTeardown, provideBuilt } from '@microeinhundert/effect-kit';
import { type CommandReference, commandReferences } from '@microeinhundert/kit-foundation/command-reference';
import { Array, Effect, Exit, JsonSchema, pipe, Result, Schema } from 'effect';

import { ChecksFailed, CommandFailed } from '#src/app/cli/command-failures.ts';
import { workspaceChecksCommand } from '#src/app/cli/workspace-checks-command.ts';
import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import type { CheckConstructor } from '#src/features/config/model/check-constructor.ts';
import { WorkspaceChecksConfigSchema } from '#src/features/config/model/workspace-checks-config.ts';

import { ReferenceRootMissing } from './reference-failures.ts';

/**
 * A Schema as one JSON Schema document, its definitions under `$defs`.
 */
const jsonSchemaDocument = (schema: Schema.Top) => {
  const document = Schema.toJsonSchemaDocument(schema);

  return {
    $defs: document.definitions,
    $schema: JsonSchema.META_SCHEMA_URI_DRAFT_2020_12,
    ...document.schema,
  };
};

/**
 * The root command of the tree, which `commandReferences` lists first; `ReferenceRootMissing` where it lists none.
 */
export const rootCommand = (commands: readonly CommandReference[]) => {
  return Effect.fromOption(Array.head(commands), () => {
    return ReferenceRootMissing.make({
      message: 'The command tree listed no command, so the reference has no root command to read the global flags from.',
    });
  });
};

/**
 * A built-in constructor as the reference lists it: the name an entry's `use` gives it, the JSON Schema of its options,
 * and the options an entry that writes none gets, as an entry would write them (none for a constructor whose options
 * an empty object does not satisfy).
 */
const checkReference = (constructor: CheckConstructor) => {
  return {
    defaults: Result.getOrNull(constructor.requireOptions({})),
    name: constructor.name,
    options: jsonSchemaDocument(constructor.options),
  };
};

/**
 * The exit code the command line's teardown ends the process with for an outcome.
 */
const exitCodeOf = (exit: Exit.Exit<unknown, unknown>) => {
  return Effect.callback<number>((resume) => {
    failClosedTeardown(exit, (code) => {
      resume(Effect.succeed(code));
    });
  });
};

/**
 * A failure of a run that found the repository does not match its baseline, for reading its exit code.
 */
const BASELINE_MISMATCH = ChecksFailed.make({
  message: 'new Violations',
});

/**
 * A failure of a run that could not check the repository, for reading its exit code.
 */
const UNCHECKED = CommandFailed.make({
  fix: 'Fix the configuration.',
  message: 'The configuration cannot be used.',
});

/**
 * The exit codes of the command line, each read from the teardown of `src/app/cli.ts` for an outcome of its kind: a
 * command that passed, a repository that does not match its baseline (`ChecksFailed`), and any other failure, such as a
 * configuration that cannot be used (`CommandFailed`).
 */
const exitCodes = Effect.gen(function* () {
  const passed = yield* exitCodeOf(Exit.void);
  const violations = yield* pipe(BASELINE_MISMATCH, Exit.fail, exitCodeOf);
  const failed = yield* pipe(UNCHECKED, Exit.fail, exitCodeOf);

  return [
    {
      code: passed,
      meaning: 'The command passed: every Violation is recorded in the baseline, and every entry of the baseline still occurs.',
    },
    {
      code: violations,
      meaning: '`check` found a new Violation, a stale baseline entry or a baseline in another order than `baseline sync` writes, or `baseline check` found the baseline stale.',
    },
    {
      code: failed,
      meaning:
        'The command could not check the repository: a usage error, a configuration that cannot be found, loaded or decoded, an unknown `--check` id, a file a Check cannot read, git failing, or a defect; `--help`, `--version`, `--completions` and a declined `--wizard` too, since they answer without checking.',
    },
  ];
});

/**
 * Everything workspace-checks' docs generate their reference pages from, read from the code: every command of the
 * `effect/cli` tree with the global flags and the exit codes, the JSON Schema of `workspace-checks.config.ts`, from the
 * Schema that decodes it, and every built-in constructor with the JSON Schema of its options. Help runs no command, so
 * the services the tree names are never used; the answer record its verdict commands require is built for the run.
 */
export const referenceModel = Effect.gen(function* () {
  const commands = yield* commandReferences(workspaceChecksCommand).pipe(provideBuilt(AnswerRecord.layer));
  const root = yield* rootCommand(commands);
  const codes = yield* exitCodes;

  return {
    checks: Array.map(BUILT_IN_CONSTRUCTORS, checkReference),
    commands,
    configuration: jsonSchemaDocument(WorkspaceChecksConfigSchema),
    exitCodes: codes,
    globalFlags: root.globalFlags,
  };
});
