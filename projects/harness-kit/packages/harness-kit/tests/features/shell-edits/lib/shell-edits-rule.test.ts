import { assert, layer } from '@effect/vitest';
import { writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, Option, pipe, Record, String, Struct, Tuple } from 'effect';

import { commitAll } from '#tests/helpers/git-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { A_CHANGED, editsProject, type Files, guessesA, namesA, NONE, noteAfter, notesOf, noteText, withoutStep } from '#tests/helpers/shell-edits-project.ts';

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
  it.effect('says which tracked files an editor that a Bash call ran may have changed, with the step to the Edit and Write tools', () => {
    return Effect.gen(function* () {
      const note = yield* noteText('python3 fix.py', {
        ...A_CHANGED,
        'README.md': '# Read me\n',
      });

      assert.strictEqual(
        note,
        "2 tracked files changed during this Bash call, and `python3` may have changed them: `README.md`, `src/a.ts`. If it did, change a file's text with the Edit and Write tools instead, so the edit can be reviewed and the hooks that follow an edit see it; `git diff` shows what this call changed.",
      );
    });
  });

  it.effect('names an editor run by its path or after another command, and a tracked file a redirection wrote', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(['/usr/bin/sed -i "" s/1/2/ src/a.ts', 'cd src && perl -pi -e s/1/2/ a.ts', 'printf "export const a = 2;\\n" > src/a.ts', 'cat new.ts >> src/a.ts'], A_CHANGED);

      assert.deepStrictEqual(Array.map(notes, withoutStep), [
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

  it.effect('says nothing of what a formatter wrote on a line that edits or moves files on another host', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(["ssh host 'sed -i s/1/2/ src/a.ts' && npx vp fmt src", "ssh host 'python3 fix.py'; npx vp fmt src", "npx vp fmt src | sed -n 1,5p > fmt.log; ssh host 'mv old.conf app.conf'"], A_CHANGED);

      assert.deepStrictEqual(notes, [NONE, NONE, NONE]);
    });
  });

  it.effect('names a file an editor here changed on a line that also runs one on another host', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(["ssh host 'python3 fix.py' && sed -i s/1/2/ src/a.ts", "ssh host 'cat app.ts' > src/a.ts"], A_CHANGED);

      assert.deepStrictEqual(Array.map(notes, withoutStep), [namesA('sed'), 'This Bash call changed a tracked file through a redirection: `src/a.ts`']);
    });
  });

  it.effect('says nothing of a tracked file the line only reads through a redirection', () => {
    return Effect.gen(function* () {
      const note = yield* noteText('npx vp fmt src && wc -l < src/a.ts', A_CHANGED);

      assert.strictEqual(note, NONE);
    });
  });

  it.effect('names a file a filter edited through the program its pipe ends in, which writes what it reads into the file', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(['sed s/1/2/ src/a.ts | sponge src/a.ts', 'sed s/1/2/ src/a.ts | tee src/a.ts'], A_CHANGED);

      assert.deepStrictEqual(Array.map(notes, withoutStep), Array.map(['sponge', 'tee'], namesA));
    });
  });

  it.effect('says nothing of what a formatter wrote on a line that gives tee or sponge another file, or none', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(
        [
          'npx vp fmt src | tee fmt.log',
          'npx vp fmt src 2>&1 | tee -a /tmp/fmt.log README.md | tail -3',
          'npx vp fmt src | sponge fmt.log',
          'npx vp fmt src | tee',
          'npx vp fmt src | tee fmt.log; mv old.log new.log',
          'npx vp fmt src 2>&1 | tee >(grep error > err.log)',
          "npx vp fmt src; cat app.conf | ssh host 'tee app.conf'",
        ],
        A_CHANGED,
      );

      assert.deepStrictEqual(notes, Array.replicate(NONE, 7));
    });
  });

  it.effect('names of the files a call changed those tee or sponge was given and those a redirection wrote, and no other', () => {
    return Effect.gen(function* () {
      const both: Files = {
        ...A_CHANGED,
        'README.md': '# Read me\n',
      };

      const notes = yield* notesOf(
        ['npx vp fmt README.md; printf x | tee src/a.ts', 'npx vp fmt README.md; cd src && printf x | sponge ./a.ts', 'printf x | tee fmt.log src/a.ts; printf y > README.md', 'npx vp fmt README.md; F=src/a.ts; printf x | tee "$F"'],
        both,
      );

      assert.deepStrictEqual(Array.map(notes, withoutStep), [namesA('tee'), namesA('sponge'), 'This Bash call changed 2 tracked files through `tee` and a redirection: `README.md`, `src/a.ts`', namesA('tee')]);
    });
  });

  it.effect('says that tee or sponge may have changed every file a call changed where it is given one the line does not tell', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(['for f in src/*.ts; do sed s/1/2/ "$f" | sponge "$f"; done', 'printf x | tee "$(git ls-files src)"', 'printf x | tee src/*.ts', 'printf x | tee src/{a,b}.ts'], A_CHANGED);

      assert.deepStrictEqual(Array.map(notes, withoutStep), Array.map(['sponge', 'tee', 'tee', 'tee'], guessesA));
    });
  });

  it.effect('names no editor for a file that a program the options leave out was given to write', () => {
    return Effect.gen(function* () {
      const project = yield* editsProject({
        editors: ['python3'],
      });

      const note = yield* noteAfter(project, 'printf x | tee src/a.ts; python3 check.py', A_CHANGED);

      assert.deepStrictEqual(note, Option.none());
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

      assert.deepStrictEqual(Option.map(note, withoutStep), Option.some('This Bash call changed a tracked file through `sed`: `src/a.ts`'));
    });
  });

  it.effect('names ten of the files a program may have changed beside the one the line tells it wrote', () => {
    return Effect.gen(function* () {
      const project = yield* editsProject();

      yield* writeFiles(project.root, sources(12, 'export const f = 1;\n'));
      yield* commitAll(project.root, 'more', '2026-01-01T11:00:00Z');

      const note = yield* noteAfter(project, 'sed -i s/1/2/ src/a.ts; python3 fix.py', Struct.assign(A_CHANGED, sources(12, 'export const f = 2;\n')));

      assert.deepStrictEqual(
        Option.map(note, withoutStep),
        Option.some(
          `${namesA('sed')}. 12 more tracked files changed in the same call, and \`python3\` may have changed them: \`src/f00.ts\`, \`src/f01.ts\`, \`src/f02.ts\`, \`src/f03.ts\`, \`src/f04.ts\`, \`src/f05.ts\`, \`src/f06.ts\`, \`src/f07.ts\`, \`src/f08.ts\`, \`src/f09.ts\` and 2 more`,
        ),
      );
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
          '12 tracked files changed during this Bash call, and `codemod` may have changed them: `src/f00.ts`, `src/f01.ts`, `src/f02.ts`, `src/f03.ts`, `src/f04.ts`, `src/f05.ts`, `src/f06.ts`, `src/f07.ts`, `src/f08.ts`, `src/f09.ts` and 2 more. Run the codemod through the Edit tool.',
        ),
      );
    });
  });
});
