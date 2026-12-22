import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, Function, Option, pipe, Record, type Schema, String, Tuple } from 'effect';

import { bashAfter, bashBefore, formatOutcome, type FormatProject, formatProject } from '#tests/helpers/format-project.ts';
import { commitAll } from '#tests/helpers/git-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * Files by path, each with its text.
 */
type Files = { readonly [Path in string]: string };

/**
 * The files every project starts with, committed: two tracked files and a `.gitignore` that ignores `dist/`.
 */
const COMMITTED: Files = {
  '.gitignore': 'dist/\n',
  'README.md': '# Readme\n',
  'src/a.ts': 'export const a = 1;\n',
};

/**
 * What the calls of a test write: a new text for the tracked `src/a.ts`.
 */
const A_CHANGED: Files = {
  'src/a.ts': 'export const a = 2;\n',
};

/**
 * What a test reads where the Policy gave no note.
 */
const NONE = 'none';

/**
 * A committed git working copy of {@link COMMITTED} whose configuration holds one `shell-edits` entry with the given
 * options.
 */
const editsProject = Effect.fnUntraced(function* (options: Schema.Json = {}) {
  const project = yield* formatProject(
    {
      policies: [
        {
          id: 'shell-edits',
          options,
          use: 'shell-edits',
        },
      ],
    },
    {
      files: COMMITTED,
    },
  );

  yield* git(project.root, ['init', '--quiet']);
  yield* commitAll(project.root, 'first', '2026-01-01T10:00:00Z');

  return project;
});

/**
 * Runs a Bash call of the given command that writes the given files: its `PreToolUse`, the write, its `PostToolUse`;
 * the context the Policy gave the agent after it.
 */
const noteAfter = Effect.fnUntraced(function* (project: FormatProject, command: string, files: Files) {
  yield* formatOutcome(project, bashBefore(project.root, command));
  yield* writeFiles(project.root, files);
  const outcome = yield* formatOutcome(project, bashAfter(project.root, command));

  return outcome.verdict.context;
});

/**
 * The note the Policy gives in a new project after the given command wrote the given files, or {@link NONE}.
 */
const noteText = Effect.fnUntraced(function* (command: string, files: Files) {
  const project = yield* editsProject();
  const note = yield* noteAfter(project, command, files);

  return Option.getOrElse(note, Function.constant(NONE));
});

/**
 * The notes the Policy gives after each of the given commands wrote the given files, one new project each.
 */
const notesOf = (commands: readonly string[], files: Files) => {
  return Effect.forEach(
    commands,
    (command) => {
      return noteText(command, files);
    },
    {
      concurrency: 1,
    },
  );
};

/**
 * The first sentence of a note: what the call changed and through what.
 */
const firstSentence = (note: string) => {
  return pipe(
    String.indexOf(note, '. '),
    Option.match({
      onNone: Function.constant(note),
      onSome: (end) => {
        return pipe(note, String.slice(0, end));
      },
    }),
  );
};

/**
 * The files of the given names below `src/`, `f00.ts` to `f<count - 1>.ts`, each with the given text.
 */
const sources = (count: number, text: string): Files => {
  return Record.fromEntries(
    Array.makeBy(count, (index) => {
      return Tuple.make(`src/f${pipe(`${index}`, String.padStart(2, '0'))}.ts`, text);
    }),
  );
};

layer(SESSION_STATE_LAYER)('shell-edits', (it) => {
  it.effect('names the tracked files a Bash call changed through an editor it ran, with the step to the Edit and Write tools', () => {
    return Effect.gen(function* () {
      const note = yield* noteText('python3 fix.py', {
        ...A_CHANGED,
        'README.md': '# Read me\n',
      });

      assert.strictEqual(
        note,
        "This Bash call changed 2 tracked files through `python3`: `README.md`, `src/a.ts`. Change a file's text with the Edit and Write tools instead, so the edit can be reviewed and the hooks that follow an edit see it; `git diff` shows what this call changed.",
      );
    });
  });

  it.effect('names an editor run by its path or after another command, and a tracked file a redirection wrote', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(['/usr/bin/sed -i "" s/1/2/ src/a.ts', 'cd src && perl -pi -e s/1/2/ a.ts', 'printf "export const a = 2;\\n" > src/a.ts', 'cat new.ts >> src/a.ts'], A_CHANGED);

      assert.deepStrictEqual(Array.map(notes, firstSentence), [
        'This Bash call changed a tracked file through `sed`: `src/a.ts`',
        'This Bash call changed a tracked file through `perl`: `src/a.ts`',
        'This Bash call changed a tracked file through a redirection: `src/a.ts`',
        'This Bash call changed a tracked file through a redirection: `src/a.ts`',
      ]);
    });
  });

  it.effect('says nothing of what is meant to write: a formatter, git, a package manager, a build, or a redirection onto an untracked file', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(['npx vp fmt src/a.ts', 'prettier --write src', 'git stash pop', 'npm install', 'npm run build > build.log', 'git diff > change.patch'], A_CHANGED);

      assert.deepStrictEqual(notes, [NONE, NONE, NONE, NONE, NONE, NONE]);
    });
  });

  it.effect('says nothing where an editor wrote only untracked or ignored files, or touched no file', () => {
    return Effect.gen(function* () {
      const built = yield* noteText('python3 build.py', {
        'dist/out.js': 'built\n',
        'generated.ts': 'export const g = 1;\n',
      });

      const untouched = yield* noteText('node --version', {});

      const reported = yield* noteText('python3 report.py > report.txt', {
        'report.txt': 'done\n',
      });

      assert.deepStrictEqual([built, untouched, reported], [NONE, NONE, NONE]);
    });
  });

  it.effect('leaves out a tracked file that was changed before the call and that the call did not touch', () => {
    return Effect.gen(function* () {
      const project = yield* editsProject();

      yield* writeFiles(project.root, {
        'README.md': '# Changed before\n',
      });

      const note = yield* noteAfter(project, 'sed -i "" s/1/2/ src/a.ts', A_CHANGED);

      assert.deepStrictEqual(Option.map(note, firstSentence), Option.some('This Bash call changed a tracked file through `sed`: `src/a.ts`'));
    });
  });

  it.effect('counts the files past the tenth, and gives the step of its hint in place of its own', () => {
    return Effect.gen(function* () {
      const project = yield* editsProject({
        editors: ['codemod'],
        hint: 'Run the codemod through the Edit tool.',
      });

      yield* writeFiles(project.root, sources(12, 'export const f = 1;\n'));
      yield* commitAll(project.root, 'more', '2026-01-01T11:00:00Z');

      const note = yield* noteAfter(project, 'codemod src', sources(12, 'export const f = 2;\n'));

      assert.deepStrictEqual(
        note,
        Option.some(
          'This Bash call changed 12 tracked files through `codemod`: `src/f00.ts`, `src/f01.ts`, `src/f02.ts`, `src/f03.ts`, `src/f04.ts`, `src/f05.ts`, `src/f06.ts`, `src/f07.ts`, `src/f08.ts`, `src/f09.ts` and 2 more. Run the codemod through the Edit tool.',
        ),
      );
    });
  });
});
