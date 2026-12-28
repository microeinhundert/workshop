import { unindent } from '@microeinhundert/effect-kit';
import { type FileTree, temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, Function, Option, Path, pipe, type Schema } from 'effect';

import { dispatchHook } from '#src/features/hook/lib/hook-dispatch.ts';
import type { StopInput } from '#src/features/session/lib/stop-check.ts';
import { recordTouch } from '#src/features/session/lib/touches.ts';
import { clonedRepository, commitAll } from '#tests/helpers/git-repositories.ts';
import { projectPolicies, type SessionVariables } from '#tests/helpers/protected-project.ts';
import { loggedCalls, writeProgram } from '#tests/helpers/recorded-programs.ts';
import { stopIn } from '#tests/helpers/stop-answers.ts';
import { DATED_TRANSCRIPT } from '#tests/helpers/stop-command-world.ts';

/**
 * A repository whose configuration lints at a stop, in the middle of a session, with stand-in linters on `PATH`.
 */
export interface LintProject {
  readonly bin: string;
  /**
   * The commit the session started from, which holds the configuration and the given files.
   */
  readonly first: string;
  readonly home: string;
  /**
   * Where the stand-in linters record each call, one line each: the program's name, the folder it ran in and each of
   * its arguments in brackets.
   */
  readonly log: string;
  readonly root: string;
  readonly variables: SessionVariables;
}

/**
 * A stand-in linter that records its call in the given log and finds nothing. It starts no program of its own, so a
 * `PATH` without the system's folders is enough for it.
 */
export const recordingLinter = (log: string) => {
  return unindent`
    #!/bin/sh
    printf '%s in %s:' "\${0##*/}" "\${PWD}" >> '${log}'
    printf ' [%s]' "$@" >> '${log}'
    printf '\\n' >> '${log}'
  `;
};

/**
 * A stand-in linter that records its call in the given log, prints each line with `bad` of the files and folders among
 * its arguments after its file and number, and exits with 1 when it found one. It asks for the file by `-H`, since GNU
 * grep leaves it out where it reads a single file, and the grep of macOS does not.
 */
const wordLinter = (log: string) => {
  return unindent`
    ${recordingLinter(log)}
    found=0
    for word in "$@"; do
      if [ -e "$word" ] && grep -Hrn bad "$word"; then found=1; fi
    done
    exit "$found"
  `;
};

/**
 * Fields of a configuration, as it writes them.
 */
type Fields = {
  readonly [Key in string]: Schema.Json;
};

/**
 * A configuration with one `lint-on-stop` entry with the given options, its other fields (`stack`, `whenFile`) the
 * given ones.
 */
export const lintConfig = (options: Fields, fields: Fields = {}): Fields => {
  return {
    policies: [
      {
        id: 'lint',
        options,
        use: 'lint-on-stop',
        ...fields,
      },
    ],
  };
};

/**
 * The stand-in linters every project has on `PATH`.
 */
const LINTERS = ['first', 'second'];

/**
 * Puts the stand-in linters into the project's folder of programs.
 */
const writeLinters = (project: LintProject) => {
  return Effect.forEach(
    LINTERS,
    (name) => {
      return writeProgram(project, name, wordLinter(project.log));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
};

/**
 * A clone whose first commit of the session's start holds the given configuration and files, with the linters `first`
 * and `second` on its `PATH`; no session has touched it.
 */
export const untouchedLintProject = Effect.fnUntraced(function* (config: Schema.Json, files: FileTree = {}) {
  const path = yield* Path.Path;
  const { root } = yield* clonedRepository();

  const bin = yield* temporaryDirectory({
    'transcript.jsonl': DATED_TRANSCRIPT,
  });

  const home = yield* temporaryDirectory();

  yield* writeFiles(root, {
    'harness.config.json': config,
    ...files,
  });

  const project: LintProject = {
    bin,
    first: yield* commitAll(root, 'before the session', '2026-01-15T10:00:00Z'),
    home,
    log: path.join(bin, 'linted.log'),
    root,
    variables: {
      PATH: Array.join([bin, '/usr/bin', '/bin'], ':'),
    },
  };

  yield* writeLinters(project);

  return project;
});

/**
 * An {@link untouchedLintProject} the session has touched.
 */
export const lintProject = Effect.fnUntraced(function* (config: Schema.Json, files: FileTree = {}) {
  const project = yield* untouchedLintProject(config, files);

  yield* recordTouch(stopIn(project.root, project.bin), project.root);

  return project;
});

/**
 * What a stop did: the text it blocks the turn with (its findings, or that the Policy could not decide), empty when it
 * lets it end, every call the linters recorded so far, and the note it leaves the agent and the user, empty for none.
 */
export interface LintOutcome {
  readonly blocked: string;
  readonly calls: readonly string[];
  readonly noted: string;
}

/**
 * Loads the project's Policies as a hook in it does and answers the given stop with them, a stop in a session started
 * in the given folder of the repository.
 */
export const lintAnswerTo = Effect.fnUntraced(function* (project: LintProject, stop: StopInput, folder: string = '.') {
  const path = yield* Path.Path;

  const list = yield* projectPolicies(project, {
    ...project.variables,
    CLAUDE_PROJECT_DIR: path.join(project.root, folder),
  });

  const verdict = yield* dispatchHook(list.policies, stop);

  const outcome: LintOutcome = {
    blocked: pipe(Option.firstSomeOf([verdict.denial, verdict.stopBlock]), Option.getOrElse(Function.constant(''))),
    calls: yield* loggedCalls(project.log),
    noted: Option.getOrElse(verdict.context, Function.constant('')),
  };

  return outcome;
});

/**
 * Answers a stop of the session's main agent, a session started in the given folder of the repository
 * ({@link lintAnswerTo}).
 */
export const lintStop = Effect.fnUntraced(function* (project: LintProject, folder: string = '.') {
  const path = yield* Path.Path;

  return yield* lintAnswerTo(project, stopIn(path.join(project.root, folder), project.bin), folder);
});
