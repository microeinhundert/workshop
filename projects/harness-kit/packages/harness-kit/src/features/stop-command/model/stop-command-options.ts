// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Schema } from 'effect';

import { DiffBasesSchema, OUTPUT_LIMIT_FIELDS, outputLimits } from '#src/features/scoped-check/model/scoped-check-options.ts';
import { StopWhenSchema } from '#src/features/session/model/stop-when.ts';
import type { OutputBounds } from '#src/features/stop-command/model/output-bound.ts';

/**
 * The options of a stop command (P11), as a configuration writes them. Each option's meaning and default are on the
 * option itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and the
 * docs site's option tables render.
 */
export const StopCommandOptionsSchema = Schema.Struct({
  diffBase: Schema.optionalKey(DiffBasesSchema),
  envSetup: Schema.optionalKey(
    Schema.String.annotate({
      description: 'Shell text run before the command in the same shell, such as `source "$NVM_DIR/nvm.sh" && nvm use`.',
      examples: ['source "$NVM_DIR/nvm.sh" && nvm use'],
    }),
  ),
  fallbackRun: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: 'The command to run on the whole tree when no diff base is found; without it the changes since `HEAD` are judged.',
      examples: ['npm run typecheck'],
    }),
  ),
  output: Schema.optionalKey(
    Schema.Struct({
      dedupe: Schema.optionalKey(
        Schema.Literals(['none', 'tsc']).annotate({
          description: 'How repeated lines are folded: `none` keeps them, `tsc` shows each TypeScript error once; `none` when absent.',
        }),
      ),
      ...OUTPUT_LIMIT_FIELDS,
    }).annotate({
      description: 'How the output is shortened for the agent: `maxLines` (120), `maxLineChars` (300) and `dedupe` (`none`, or `tsc` to show each TypeScript error once).',
    }),
  ),
  require: Schema.optionalKey(
    Schema.Struct({
      file: Schema.NonEmptyString.annotate({
        description: 'A file the command needs, relative to the folder the Policy works in.',
        examples: ['node_modules/.bin/tsc'],
      }),
      hint: Schema.NonEmptyString.annotate({
        description: 'What the stop tells the agent to do while the file is missing.',
        examples: ['Run `npm ci` first.'],
      }),
    }).annotate({
      description: 'A `file` the command needs, relative to the folder; while it is missing the stop blocks with `hint`.',
    }),
  ),
  retryOnExit: Schema.Int.pipe(Schema.Array)
    .annotate({
      description: 'Exit codes after which the command runs once more, such as 130 and 143 for an interruption.',
    })
    .pipe(Schema.optionalKey),
  run: Schema.NonEmptyString.annotate({
    description: 'The command, run by `bash` in the folder the Policy works in; `{diff_base}` stands for the diff base commit.',
    examples: ['npx tsc --noEmit'],
  }),
  when: StopWhenSchema.annotate({
    description:
      'When the check runs: `touched`, when the session holds a Touch; `changed`, also when `git status` shows a changed file that `whenChanged` covers; `always`, at every stop (the changes since the diff base still decide whether the command runs); `touched` when absent.',
  }).pipe(Schema.optionalKey),
  whenChanged: Schema.String.annotate({
    examples: ['src/**/*.ts'],
  })
    .pipe(Schema.Array)
    .annotate({
      description: 'Globs, relative to that folder, of the changed files (committed since the diff base, uncommitted or untracked) that make it run; any change when absent.',
    })
    .pipe(Schema.optionalKey),
});

/**
 * The options of a stop command.
 */
export type StopCommandOptions = typeof StopCommandOptionsSchema.Type;

/**
 * The output bounds of the options, with the defaults for what they leave out.
 */
export const outputBounds = (options: StopCommandOptions): OutputBounds => {
  return {
    ...outputLimits(options.output),
    dedupe: options.output?.dedupe ?? 'none',
  };
};
