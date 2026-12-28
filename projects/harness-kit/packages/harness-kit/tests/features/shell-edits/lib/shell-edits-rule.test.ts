import { assert, layer } from '@effect/vitest';
import { writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, Function, Option, pipe, Record, String, Tuple } from 'effect';

import { bashAfter, bashBefore, formatOutcome, type FormatProject } from '#tests/helpers/format-project.ts';
import { commitAll } from '#tests/helpers/git-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { A_CHANGED, editsProject, type Files, firstSentence } from '#tests/helpers/shell-edits-project.ts';

/**
 * What a test reads where the Policy gave no note.
 */
const NONE = 'none';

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
 * The first sentence of the note on a call that changed `src/a.ts` alone through the given program.
 */
const namesA = (program: string) => {
  return `This Bash call changed a tracked file through \`${program}\`: \`src/a.ts\``;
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

  it.effect('says nothing of what a formatter wrote on a line that also runs sed or awk without an in-place flag', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(
        [
          'npx vp fmt src/a.ts && git diff | sed -n 1,20p',
          'npx vp fmt src > fmt.log 2>&1; sed -n 1,5p fmt.log',
          'npx vp fmt src | gsed -es/i/x/ > fmt.log',
          "npx vp fmt src && git diff --stat | awk '{ print $1 }'",
          "npx vp fmt src && git status --short | gawk -i join -F: '{ print $2 }'",
        ],
        A_CHANGED,
      );

      assert.deepStrictEqual(notes, [NONE, NONE, NONE, NONE, NONE]);
    });
  });

  it.effect('says nothing of what a formatter wrote on a line that also runs perl or ruby over each line of its input', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(
        [
          "npx vp fmt src && git diff | perl -ne 'print if /^[+]/'",
          "npx vp fmt src && git diff --numstat | perl -MList::Util=sum -lane 'print $F[0]'",
          "npx vp fmt src && git diff --numstat | perl -F: -e 'print $F[0]'",
          "npx vp fmt src && git diff | ruby -rjson -pe '$_.upcase!'",
          "npx vp fmt src && git diff | ruby -W -ne 'puts $_'",
        ],
        A_CHANGED,
      );

      assert.deepStrictEqual(notes, [NONE, NONE, NONE, NONE, NONE]);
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

      assert.deepStrictEqual(Array.map(notes, firstSentence), [namesA('sed'), 'This Bash call changed a tracked file through a redirection: `src/a.ts`']);
    });
  });

  it.effect('says nothing of a tracked file the line only reads through a redirection', () => {
    return Effect.gen(function* () {
      const note = yield* noteText('npx vp fmt src && wc -l < src/a.ts', A_CHANGED);

      assert.strictEqual(note, NONE);
    });
  });

  it.effect('names a file a stream editor edited in place, whichever way its flag is written', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(
        [
          "sed -ni.bak '1p' src/a.ts",
          'sed s/1/2/ -i src/a.ts',
          "sed -I '' s/1/2/ src/a.ts",
          'git ls-files src | xargs sed -i s/1/2/',
          'gsed --in-place=.bak s/1/2/ src/a.ts',
          "gawk -i inplace '{ print }' src/a.ts",
          "awk --include=inplace '{ print }' src/a.ts",
          "perl -0777pi -e 's/1/2/' src/a.ts",
          "ruby -i.bak -pe '$_.upcase!' src/a.ts",
        ],
        A_CHANGED,
      );

      assert.deepStrictEqual(Array.map(notes, firstSentence), Array.map(['sed', 'sed', 'sed', 'sed', 'gsed', 'gawk', 'awk', 'perl', 'ruby'], namesA));
    });
  });

  it.effect('names a file a script or a bare -e of perl or ruby changed, which needs no in-place flag', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(['perl fix.pl', 'perl fix.pl -n', "perl -e 'rename q(new.ts), q(src/a.ts)'", 'ruby fix.rb', 'ruby -W:no-experimental fix.rb', 'git diff | sed -n 1,20p; python3 fix.py'], A_CHANGED);

      assert.deepStrictEqual(Array.map(notes, firstSentence), Array.map(['perl', 'perl', 'perl', 'ruby', 'ruby', 'python3'], namesA));
    });
  });

  it.effect('names a file a script of perl or ruby changed, where an option before it holds a value in its own word', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(['perl -0xFF fix.pl', 'perl -dt:Trace fix.pl', 'perl -wd:Trace fix.pl', 'perl -CSDa fix.pl', 'ruby -Kn fix.rb', 'ruby -wW:no-experimental fix.rb'], A_CHANGED);

      assert.deepStrictEqual(Array.map(notes, firstSentence), Array.map(['perl', 'perl', 'perl', 'perl', 'ruby', 'ruby'], namesA));
    });
  });

  it.effect('names a file a filter edited through a copy the line then moves or copies onto it', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(['sed s/1/2/ src/a.ts > a.tmp && mv a.tmp src/a.ts', 'for f in src/*.ts; do sed s/1/2/ "$f" > "$f.tmp" && /bin/mv "$f.tmp" "$f"; done', "awk '{ print }' src/a.ts > a.tmp; cp a.tmp src/a.ts"], A_CHANGED);

      assert.deepStrictEqual(Array.map(notes, firstSentence), Array.map(['sed', 'sed', 'awk'], namesA));
    });
  });

  it.effect('names a file a filter edited through the program its pipe ends in, which writes what it reads into the file', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(['sed s/1/2/ src/a.ts | sponge src/a.ts', 'sed s/1/2/ src/a.ts | tee src/a.ts'], A_CHANGED);

      assert.deepStrictEqual(Array.map(notes, firstSentence), Array.map(['sponge', 'tee'], namesA));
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

      assert.deepStrictEqual(Array.map(notes, firstSentence), [namesA('tee'), namesA('sponge'), 'This Bash call changed 2 tracked files through `tee` and a redirection: `README.md`, `src/a.ts`', namesA('tee')]);
    });
  });

  it.effect('names every file a call changed where tee or sponge is given one the line does not tell, which may be any of them', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(['for f in src/*.ts; do sed s/1/2/ "$f" | sponge "$f"; done', 'printf x | tee "$(git ls-files src)"', 'printf x | tee src/*.ts', 'printf x | tee src/{a,b}.ts'], A_CHANGED);

      assert.deepStrictEqual(Array.map(notes, firstSentence), Array.map(['sponge', 'tee', 'tee', 'tee'], namesA));
    });
  });

  it.effect('names a file a filter edited through a copy tee wrote, which the line then moves onto it', () => {
    return Effect.gen(function* () {
      const note = yield* noteText('sed s/1/2/ src/a.ts | tee a.tmp && mv a.tmp src/a.ts', A_CHANGED);

      assert.strictEqual(firstSentence(note), namesA('sed'));
    });
  });

  it.effect('says nothing of a filter where the line redirects into a file and moves none, or moves one and redirects into none', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(['npx vp fmt src | sed -n 1,5p > fmt.log', 'npx vp fmt src 2>/dev/null | sed -n 1,5p; mv old.log new.log'], A_CHANGED);

      assert.deepStrictEqual(notes, [NONE, NONE]);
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
