import { unindent } from '@microeinhundert/effect-kit';
import { git } from '@microeinhundert/git/testing';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, pipe, type Schema, String } from 'effect';

import { PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import type { StopInput } from '#src/features/session/lib/stop-check.ts';
import { recordTouch } from '#src/features/session/lib/touches.ts';
import { STOP_COMMAND_CONSTRUCTOR } from '#src/features/stop-command/lib/stop-command-constructor.ts';
import { clonedRepository } from '#tests/helpers/git-repositories.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { stopIn } from '#tests/helpers/stop-answers.ts';

/**
 * The first line of a transcript whose session started after the first commit of `clonedRepository`.
 */
export const DATED_TRANSCRIPT = '{"type":"user","timestamp":"2026-02-01T00:00:00.000Z"}\n';

/**
 * The stand-in check script: it appends its arguments to `calls`, prints its run number, `LINT_MODE` and the text of
 * `extra`, and exits with the code on the line of `codes` for its run (0 when there is none).
 */
const CHECK_SCRIPT = unindent`
  tools=$(dirname "$0")
  echo "$*" >> "$tools/calls"
  run=$(wc -l < "$tools/calls" | tr -d " ")
  code=$(sed -n "$run,$run p" "$tools/codes" 2>/dev/null)
  [ -n "$code" ] || code=0
  echo "lint run $run mode=$LINT_MODE"
  cat "$tools/extra" 2>/dev/null
  exit "$code"
`;

/**
 * A folder outside the repository with the check script, the exit codes of its runs, one per line, and the session's
 * transcript.
 */
export const toolsWith = (codes: string, transcript: string) => {
  return temporaryDirectory({
    'check.sh': CHECK_SCRIPT,
    codes,
    'transcript.jsonl': transcript,
  });
};

/**
 * The arguments of each run of the check script.
 */
export const callsIn = Effect.fnUntraced(function* (tools: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const text = yield* fileSystem.readFileString(`${tools}/calls`).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed('');
    }),
  );

  return pipe(text, String.split('\n'), Array.filter(String.isNonEmpty));
});

/**
 * The options most cases configure: the session start, then the merge base with `origin/main`, and the check script
 * on the diff base, for changes below `apps/`.
 */
export const optionsFor = (tools: string) => {
  return {
    diffBase: [
      'session-start',
      {
        mergeBase: 'origin/main',
      },
    ],
    run: `sh ${tools}/check.sh {diff_base}`,
    whenChanged: ['apps/**'],
  };
};

/**
 * The stop check's answer to the given stop, with the given options, run as the kit runs a configured Policy working in
 * the given folder.
 */
export const checkAnswerTo = Effect.fnUntraced(function* (root: string, stop: StopInput, options: Schema.Json) {
  const rule = yield* Effect.fromResult(
    STOP_COMMAND_CONSTRUCTOR.requireRule(options, {
      id: PolicyIdSchema.make('lint'),
    }),
  );

  return yield* rule.run(stop).pipe(placedAt(root));
});

/**
 * The stop check's answer to a stop of the main agent in the given working copy ({@link checkAnswerTo}).
 */
export const checkAnswer = (root: string, tools: string, options: Schema.Json) => {
  return checkAnswerTo(root, stopIn(root, tools), options);
};

/**
 * A clone on `feature/login` from `main`, touched by the session, and the tools of a session that started after the
 * first commit, whose check runs exit with the given codes.
 */
export const touchedClone = Effect.fnUntraced(function* (codes: string) {
  const repository = yield* clonedRepository();
  const tools = yield* toolsWith(codes, DATED_TRANSCRIPT);
  yield* git(repository.root, ['checkout', '--quiet', '-b', 'feature/login']);
  yield* recordTouch(stopIn(repository.root, tools), repository.root);

  return {
    ...repository,
    tools,
  };
});
