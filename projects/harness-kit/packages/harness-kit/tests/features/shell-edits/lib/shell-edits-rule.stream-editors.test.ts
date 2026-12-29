import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, Option } from 'effect';

import { bashAfter, bashBefore, formatOutcome } from '#tests/helpers/format-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { A_CHANGED, editsProject, type Files, guessesA, namesA, NONE, notesOf, noteText, withoutStep } from '#tests/helpers/shell-edits-project.ts';

layer(SESSION_STATE_LAYER)('shell-edits of a line that runs a stream editor', (it) => {
  it.effect('says nothing of what a formatter wrote on a line that also runs sed or awk without an in-place flag', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(
        [
          'npx vp fmt src/a.ts && git diff | sed -n 1,20p',
          'npx vp fmt src > fmt.log 2>&1; sed -n 1,5p fmt.log',
          'npm run -s lint --prefix src -- --fix 2>&1 | tail -8; sed -n 92,175p src/a.ts; git diff --stat',
          'npx vp fmt src | gsed -es/i/x/ > fmt.log',
          "npx vp fmt src && git diff --stat | awk '{ print $1 }'",
          "npx vp fmt src && git status --short | gawk -i join -F: '{ print $2 }'",
        ],
        A_CHANGED,
      );

      assert.deepStrictEqual(notes, [NONE, NONE, NONE, NONE, NONE, NONE]);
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

  it.effect('names a file a stream editor edited in place, whichever way its flag is written', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(
        [
          "sed -ni.bak '1p' src/a.ts",
          'sed s/1/2/ -i src/a.ts',
          "sed -I '' s/1/2/ src/a.ts",
          'FLAG=-i; sed $FLAG s/1/2/ src/a.ts',
          'gsed --in-place=.bak s/1/2/ src/a.ts',
          "gawk -i inplace '{ print }' src/a.ts",
          "awk --include=inplace '{ print }' src/a.ts",
          "perl -0777pi -e 's/1/2/' src/a.ts",
          "ruby -i.bak -pe '$_.upcase!' src/a.ts",
        ],
        A_CHANGED,
      );

      assert.deepStrictEqual(Array.map(notes, withoutStep), Array.map(['sed', 'sed', 'sed', 'sed', 'gsed', 'gawk', 'awk', 'perl', 'ruby'], namesA));
    });
  });

  it.effect('says nothing of what a formatter or another program wrote on a line that edits another file in place', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(
        [
          "sed -i '' s/1/2/ message.txt && npx vp fmt src",
          'S=/tmp/scratch; npm run -s lint -- --fix; sed -i.bak s/1/2/ "$S/check.mjs"',
          "npx vp fmt src; perl -pi -e 's/1/2/' notes.md",
          "gawk -i inplace '{ print }' n=1 notes.md; npx vp fmt src",
          'git show HEAD:a.ts > a.tmp && mv a.tmp src/a.ts && sed -i s/1/2/ message.txt',
        ],
        A_CHANGED,
      );

      assert.deepStrictEqual(notes, [NONE, NONE, NONE, NONE, NONE]);
    });
  });

  it.effect('names of the files a call changed those the line edits in place, and a script beside it only where another changed', () => {
    return Effect.gen(function* () {
      const both: Files = {
        ...A_CHANGED,
        'README.md': '# Read me\n',
      };

      const beside = yield* notesOf(["npx vp fmt README.md; sed -i '' s/1/2/ src/a.ts", "sed -i '' s/1/2/ src/a.ts; python3 fix.py"], both);
      const alone = yield* noteText("sed -i '' s/1/2/ src/a.ts; python3 check.py", A_CHANGED);

      assert.deepStrictEqual(Array.map([...beside, alone], withoutStep), [namesA('sed'), `${namesA('sed')}. Another tracked file changed in the same call, and \`python3\` may have changed it: \`README.md\``, namesA('sed')]);
    });
  });

  it.effect('says that a stream editor in place may have changed a file where the line does not tell the file, or then moves the edited copy onto it', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(
        [
          'sed -i s/1/2/ $(git ls-files src)',
          'git ls-files src | xargs sed -i s/1/2/',
          'sed -i s/1/2/ src/*.ts',
          'FILES="src/a.ts src/b.ts"; sed -i s/1/2/ $FILES',
          'git ls-files src | xargs sed -i s/1/2/ README.md',
          'cd "$(git rev-parse --show-toplevel)" && sed -i s/1/2/ src/a.ts',
          'cp src/a.ts a.tmp; sed -i s/1/2/ a.tmp; mv a.tmp src/a.ts',
          'perl -i fix.pl README.md',
        ],
        A_CHANGED,
      );

      assert.deepStrictEqual(Array.map(notes, withoutStep), Array.map(['sed', 'sed', 'sed', 'sed', 'sed', 'sed', 'sed', 'perl'], guessesA));
    });
  });

  it.effect('says that a script or a bare -e of perl or ruby may have changed a file, which needs no in-place flag', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(['perl fix.pl', 'perl fix.pl -n', "perl -e 'rename q(new.ts), q(src/a.ts)'", 'ruby fix.rb', 'ruby -W:no-experimental fix.rb', 'git diff | sed -n 1,20p; python3 fix.py'], A_CHANGED);

      assert.deepStrictEqual(Array.map(notes, withoutStep), Array.map(['perl', 'perl', 'perl', 'ruby', 'ruby', 'python3'], guessesA));
    });
  });

  it.effect('says that a script of perl or ruby may have changed a file, where an option before it holds a value in its own word', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(['perl -0xFF fix.pl', 'perl -dt:Trace fix.pl', 'perl -wd:Trace fix.pl', 'perl -CSDa fix.pl', 'ruby -Kn fix.rb', 'ruby -wW:no-experimental fix.rb'], A_CHANGED);

      assert.deepStrictEqual(Array.map(notes, withoutStep), Array.map(['perl', 'perl', 'perl', 'perl', 'ruby', 'ruby'], guessesA));
    });
  });

  it.effect('says that a filter may have changed a file through a copy the line then moves or copies onto it', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(['sed s/1/2/ src/a.ts > a.tmp && mv a.tmp src/a.ts', 'for f in src/*.ts; do sed s/1/2/ "$f" > "$f.tmp" && /bin/mv "$f.tmp" "$f"; done', "awk '{ print }' src/a.ts > a.tmp; cp a.tmp src/a.ts"], A_CHANGED);

      assert.deepStrictEqual(Array.map(notes, withoutStep), Array.map(['sed', 'sed', 'awk'], guessesA));
    });
  });

  it.effect('says that a filter may have changed a file through a copy tee wrote, which the line then moves onto it', () => {
    return Effect.gen(function* () {
      const note = yield* noteText('sed s/1/2/ src/a.ts | tee a.tmp && mv a.tmp src/a.ts', A_CHANGED);

      assert.strictEqual(withoutStep(note), guessesA('sed'));
    });
  });

  it.effect('says that a filter may have changed a file through a folder of copies, or through a copy the line does not tell', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(
        [
          'sed s/1/2/ src/a.ts > out/a.ts && cp -R out/ src',
          'sed s/1/2/ src/a.ts > new/src/a.ts && cp -R new/src .',
          'sed s/1/2/ src/a.ts > out/a.ts && mv out/*.ts src/',
          'sed s/1/2/ src/a.ts > "$(mktemp)" && mv new.ts src/a.ts',
          'sed s/1/2/ src/a.ts > src/a.ts.tmp && mv src/a.ts{.tmp,}',
          'sed s/1/2/ src/a.ts > a.tmp; ls *.tmp | xargs -I% mv % src/a.ts',
          'sed s/1/2/ src/a.ts > a.tmp; git ls-files src | xargs -n1 cp a.tmp',
        ],
        A_CHANGED,
      );

      assert.deepStrictEqual(Array.map(notes, withoutStep), Array.replicate(guessesA('sed'), 7));
    });
  });

  it.effect('says that a stream editor may have changed the file git mv moved its edit to, by the new name', () => {
    return Effect.gen(function* () {
      const project = yield* editsProject();
      const command = 'sed -i s/1/2/ src/a.ts && git mv src/a.ts src/b.ts';

      yield* formatOutcome(project, bashBefore(project.root, command));
      yield* writeFiles(project.root, A_CHANGED);
      yield* git(project.root, ['mv', 'src/a.ts', 'src/b.ts']);
      const { verdict } = yield* formatOutcome(project, bashAfter(project.root, command));

      assert.deepStrictEqual(Option.map(verdict.context, withoutStep), Option.some('A tracked file changed during this Bash call, and `sed` may have changed it: `src/b.ts`'));
    });
  });

  it.effect('says that a stream editor may have changed a file, in place or through a copy, that git mv then moves onto it', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(
        [
          'sed -i s/1/2/ src/b.ts && git mv -f src/b.ts src/a.ts',
          'sed s/1/2/ src/a.ts > tmp.ts && git add tmp.ts && git mv -f tmp.ts src/a.ts',
          'sed -i s/1/2/ src/b.ts && git -C src mv -kv b.ts a.ts',
          'sed -i s/1/2/ out/a.ts && git mv -f out/a.ts src',
          'sed -i s/1/2/ src/b.ts && git -C "$(git rev-parse --show-toplevel)" mv src/b.ts src/a.ts',
          'sed -i s/1/2/ src/b.ts && git --git-dir=../.git --work-tree=.. mv src/b.ts src/a.ts',
          'sed -i s/1/2/ src/b.ts; GIT_WORK_TREE=.. git mv src/b.ts src/a.ts',
          'sed -i s/1/2/ src/b.ts; git ls-files src | xargs -I% git mv % src/a.ts',
        ],
        A_CHANGED,
      );

      assert.deepStrictEqual(Array.map(notes, withoutStep), Array.replicate(guessesA('sed'), 8));
    });
  });

  it.effect('says nothing of what a formatter wrote on a line where git mv moves another file, or none', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(
        ['sed -i s/1/2/ notes.md && git mv notes.md docs.md && npx vp fmt src', 'sed -i s/1/2/ src/b.ts && git mv -nf src/b.ts src/a.ts; npx vp fmt src', 'sed -i s/1/2/ src/b.ts && git add src/b.ts src/a.ts; npx vp fmt src'],
        A_CHANGED,
      );

      assert.deepStrictEqual(notes, [NONE, NONE, NONE]);
    });
  });

  it.effect('says nothing of a filter where the line redirects into a file and moves none, or moves one and redirects into none', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(['npx vp fmt src | sed -n 1,5p > fmt.log', 'npx vp fmt src 2>/dev/null | sed -n 1,5p; mv old.log new.log'], A_CHANGED);

      assert.deepStrictEqual(notes, [NONE, NONE]);
    });
  });

  it.effect('says nothing of a filter that only reads on a line that moves or copies none of its output onto a changed file', () => {
    return Effect.gen(function* () {
      const notes = yield* notesOf(
        [
          "cp README.md docs.md && npx vp fmt src/a.ts; awk 'length > 1000' src/a.ts; printf x > message.txt",
          'npx vp fmt src > fmt.log 2>&1; sed -n 1,5p fmt.log; mv fmt.log old.log',
          'npx vp fmt src | tee fmt.log | sed -n 1,5p; S=/tmp/logs; cp fmt.log "$S/"',
          'npx vp fmt src > fmt.log; sed -n 1,5p fmt.log; mv fmt.log src/',
          'npx vp fmt src > /tmp/fmt.log; sed -n 1,5p /tmp/fmt.log; mv /tmp/fmt.log .',
          'npx vp fmt src > fmt.log; sed -n 1,5p fmt.log; mv *.log logs/',
        ],
        A_CHANGED,
      );

      assert.deepStrictEqual(notes, Array.replicate(NONE, 6));
    });
  });
});
