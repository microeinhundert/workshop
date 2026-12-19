import { git } from '@microeinhundert/git/testing';
import { Effect, FileSystem, Option, Path, pipe, Schema, String } from 'effect';

import { FORMAT_ON_EDIT } from '#src/features/format/lib/format-on-edit-constructor.ts';
import { formatOnEditRuleWith } from '#src/features/format/lib/format-on-edit-rule.ts';
import { FormatOnEditOptionsSchema } from '#src/features/format/model/formatter.ts';
import { GitReads } from '#src/features/git/api/git-reads.ts';
import { PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import type { Verdict } from '#src/features/hook/model/verdict.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { bashBefore, type FormatProject, formatProject } from '#tests/helpers/format-project.ts';
import { commitAll } from '#tests/helpers/git-repositories.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';

/**
 * The Policy's options: a `tidy` formatter for every `.ts` file, with the shell writes on.
 */
export const OPTIONS = {
  formatters: [
    {
      glob: '**/*.ts',
      run: ['tidy', '{file}'],
    },
  ],
  shellWrites: true,
};

/**
 * The Policy's options as the Policy reads them.
 */
const decodeOptions = Schema.decodeUnknownEffect(FormatOnEditOptionsSchema);

/**
 * A committed git working copy whose `format` Policy has the {@link OPTIONS}.
 */
export const markProject = Effect.gen(function* () {
  const project = yield* formatProject(
    {
      policies: [
        {
          id: 'format',
          options: OPTIONS,
          use: 'format-on-edit',
        },
      ],
    },
    {
      files: {},
      onPath: ['tidy'],
    },
  );

  yield* git(project.root, ['init', '--quiet']);
  yield* commitAll(project.root, 'first', '2026-01-01T10:00:00Z');

  return project;
});

/**
 * The extension of the files {@link writeNamed} writes.
 */
export const EXTENSION = '.txt';

/**
 * A Verdict that lets the call run and says nothing.
 */
export const ALLOWED: Verdict = {
  context: Option.none(),
  denial: Option.none(),
  question: Option.none(),
  stopBlock: Option.none(),
};

/**
 * Runs what the Policy does before a `Bash` call (of the given id, or none) once the call has the given Verdict; the
 * marks the session then holds, as text.
 */
export const markTextsAfter = Effect.fnUntraced(function* (project: FormatProject, toolUse: Option.Option<string>, verdict: Verdict) {
  const sessionState = yield* SessionState;
  const call = bashBefore(project.root, 'generate', toolUse);

  const rule = yield* Effect.fromResult(
    FORMAT_ON_EDIT.requireRule(OPTIONS, {
      id: PolicyIdSchema.make('format'),
    }),
  );

  const afterVerdict = yield* Effect.fromNullishOr(rule.afterVerdict);

  yield* afterVerdict(call, verdict).pipe(placedAt(project.root));

  return yield* sessionState.list(call, 'shell-marks');
});

/**
 * Runs what the Policy does before a `Bash` call of the given id once the call has the given Verdict, on the given git
 * reads instead of those of the process spawner; the marks the session then holds, as text.
 */
export const markTextsAfterReading = Effect.fnUntraced(function* (project: FormatProject, toolUse: Option.Option<string>, gitReads: GitReads['Service']) {
  const sessionState = yield* SessionState;
  const call = bashBefore(project.root, 'generate', toolUse);

  const options = yield* decodeOptions(OPTIONS);

  const afterVerdict = formatOnEditRuleWith(options, {
    configFolder: Option.none(),
    id: PolicyIdSchema.make('format'),
    override: Option.none(),
  });

  yield* afterVerdict(call, ALLOWED).pipe(Effect.provideService(GitReads, gitReads), placedAt(project.root));

  return yield* sessionState.list(call, 'shell-marks');
});

/**
 * How many marks the session holds after what the Policy does before a `Bash` call of the given id.
 */
export const marksAfter = Effect.fnUntraced(function* (project: FormatProject, toolUse: string, verdict: Verdict) {
  const texts = yield* markTextsAfter(project, Option.some(toolUse), verdict);

  return texts.length;
});

/**
 * Writes one untracked file of the given index whose name is this many characters long.
 */
export const writeNamed = Effect.fnUntraced(function* (project: FormatProject, index: number, length: number) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const prefix = `${index}-`;
  const name = pipe(prefix, String.concat(pipe('x', String.repeat(length - prefix.length - EXTENSION.length))), String.concat(EXTENSION));

  yield* fileSystem.writeFileString(path.join(project.root, name), 'x');
});
