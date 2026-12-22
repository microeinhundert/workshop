import { assert, layer } from '@effect/vitest';
import { Effect, pipe, String } from 'effect';

import { allAnswered, answersFor, type LineAnswer } from '#tests/helpers/main-checkout-decisions.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * Lines of one kind, with the answer the Policy gives each of them under both values of `unknown`.
 */
interface LineTable {
  readonly answer: LineAnswer;
  readonly kind: string;
  readonly lines: readonly string[];
}

/**
 * Lines the Policy refused before it followed what a shell exports, each of which runs `git commit` in the main
 * checkout in bash or zsh: a reading that follows more of the shell must keep refusing every one, under both settings.
 */
const STILL_REFUSED: readonly LineTable[] = [
  {
    answer: 'refused',
    kind: 'a child shell given text its parent expands',
    lines: [
      'D=MAIN; sh -c "git -C $D commit -am x"',
      `D=MAIN; bash -c "cd \${D} && git commit -am x"`,
      "D=MAIN; sh -c 'git -C '$D' commit -am x'",
      'D=MAIN; bash <<EOF\ngit -C $D commit -am x\nEOF',
      'D=MAIN; cat <<EOF | sh\ngit -C $D commit -am x\nEOF',
      'D=MAIN; bash <<< "git -C $D commit -am x"',
      'D=MAIN; echo "git -C $D commit -am x" | sh',
      'D=MAIN; bash <(echo "git -C $D commit -am x")',
      'D=MAIN; echo x | xargs sh -c "git -C $D commit -am x"',
      'D=MAIN; env -S "git -C $D commit -am x"',
      'D=MAIN; D=WORKTREE sh -c "git -C $D commit -am x"',
    ],
  },
  {
    answer: 'refused',
    kind: 'a declaration on a part of the line that may not run',
    lines: [
      'D=MAIN; true || export D=WORKTREE; git -C "$D" commit -am x',
      'D=MAIN; if false; then export D=WORKTREE; fi; git -C "$D" commit -am x',
      'D=MAIN; case x in y) export D=WORKTREE;; esac; git -C "$D" commit -am x',
      'D=MAIN; while false; do export D=WORKTREE; done; git -C "$D" commit -am x',
      'D=MAIN; for x in; do declare D=WORKTREE; done; git -C "$D" commit -am x',
      'D=MAIN; eval \'false && export D=WORKTREE\'; git -C "$D" commit -am x',
      'D=MAIN; [ -n "$NOPE" ] && export D=WORKTREE; cd "$D" && git commit -am x',
    ],
  },
  {
    answer: 'refused',
    kind: 'a declaration that assigns nothing in bash or zsh',
    lines: [
      'D=MAIN; readonly D; export D=WORKTREE; git -C "$D" commit -am x',
      'D=MAIN; declare -p D=WORKTREE; git -C "$D" commit -am x',
      'D=MAIN; declare -F D=WORKTREE; git -C "$D" commit -am x',
      'D=MAIN; export -q D=WORKTREE; git -C "$D" commit -am x',
      'D=MAIN; local D=WORKTREE; git -C "$D" commit -am x',
      'D=MAIN; export() { :; }; export D=WORKTREE; git -C "$D" commit -am x',
    ],
  },
  {
    answer: 'refused',
    kind: 'a child shell given a variable exported where the walk does not see it',
    lines: [
      'TMPDIR=MAIN; sh -c \'git -C "$TMPDIR" commit -am x\'',
      'D=MAIN; e() { export D; }; e; sh -c \'git -C "$D" commit -am x\'',
      'setopt allexport; D=MAIN; sh -c \'git -C "$D" commit -am x\'',
      'set -o all_export; D=MAIN; sh -c \'git -C "$D" commit -am x\'',
      'shopt -so allexport; D=MAIN; sh -c \'git -C "$D" commit -am x\'',
      'bash -ac \'D=MAIN; sh -c "git -C \\$D commit -am x"\'',
      'D=MAIN; time export D; sh -c \'git -C "$D" commit -am x\'',
      'D=MAIN; true | export D; sh -c \'git -C "$D" commit -am x\'',
      'D=MAIN; E=export; $E D; sh -c \'git -C "$D" commit -am x\'',
    ],
  },
  {
    answer: 'refused',
    kind: 'a relative folder after a call of a function that moves',
    lines: ['go() { cd .; }; [ -n "$NOPE" ] || unset -f go; go; git -C ../../.. commit -am x', "go() { cd .; }; export -f go; bash -c 'go; git -C ../../.. commit -am x'"],
  },
  {
    answer: 'refused',
    kind: 'a home folder behind a declaration, over a value the line had set',
    lines: ['D=MAIN; export D=~/MAIN; cd "$D" && git commit -am x'],
  },
];

/**
 * Lines whose folder the Policy did not know before, or placed in the worktree, though they run in the main checkout.
 */
const NOW_REFUSED: readonly LineTable[] = [
  {
    answer: 'refused',
    kind: 'a value a declaration sets',
    lines: [
      'export D=MAIN; git -C "$D" commit -am x',
      'declare -x D=MAIN; cd "$D" && git commit -am x',
      'readonly D=MAIN; git -C "$D" commit -am x',
      'N=D; export "$N=MAIN"; git -C "$D" commit -am x',
      'export D=~/MAIN; cd "$D" && git commit -am x',
      'declare -x D=~/MAIN; cd "$D" && git commit -am x',
      'export D=MAIN; true || export D=WORKTREE; git -C "$D" commit -am x',
      'export D=MAIN; readonly D; export D=WORKTREE; git -C "$D" commit -am x',
    ],
  },
  {
    answer: 'refused',
    kind: 'a child shell given an export or a prefix',
    lines: [
      'export D=MAIN; sh -c \'git -C "$D" commit -am x\'',
      'set -a; D=MAIN; sh -c \'git -C "$D" commit -am x\'',
      'D=WORKTREE; D=MAIN sh -c \'git -C "$D" commit -am x\'',
      'D=WORKTREE; env D=MAIN sh -c \'git -C "$D" commit -am x\'',
      'echo \'git -C "$D" commit -am x\' | D=MAIN sh',
    ],
  },
  {
    answer: 'refused as unknown',
    kind: 'a function that moves, on a branch or exported to a child shell',
    lines: [
      'go() { cd MAIN; }; true || go() { :; }; go; git commit -am x',
      'go() { cd MAIN; }; if false; then unset -f go; fi; go; git commit -am x',
      "go() { cd MAIN; }; export -f go; bash -c 'go; git commit -am x'",
      "go() { cd MAIN; }; e() { export -f go; }; e; bash -c 'go; git commit -am x'",
    ],
  },
  {
    answer: 'refused as unknown',
    kind: 'a value the line may have changed where the walk cannot read it',
    lines: [
      'D=WORKTREE; read D <<< MAIN; git -C "$D" commit -am x',
      'D=WORKTREE; printf -v D %s MAIN; git -C "$D" commit -am x',
      'D=WORKTREE; for D in MAIN; do git -C "$D" commit -am x; done',
      'D=WORKTREE; source env.sh; cd WORKTREE; git -C "$D" commit -am x',
      'D=WORKTREE; go() { cd .; D=MAIN; }; go; cd WORKTREE; git -C "$D" commit -am x',
      'D=WORKTREE; export "$(pick)=MAIN"; git -C "$D" commit -am x',
      'D=WORKTREE; unset "$(pick)"; git -C "$D" commit -am x',
      `D=WORKTREE; unset D; : \${D:=MAIN}; git -C "$D" commit -am x`,
    ],
  },
  {
    answer: 'refused',
    kind: 'a value the line removed, which leaves git where the shell is',
    lines: ['D=WORKTREE; unset D; (cd MAIN && git -C "$D" commit -am x)'],
  },
  {
    answer: 'refused',
    kind: 'an arm of a quoted *, which matches that one character',
    lines: ['D=MAIN; case a in "*") D=WORKTREE;; esac; git -C "$D" commit -am x', 'D=MAIN; case a in \'*\') D=WORKTREE;; esac; git -C "$D" commit -am x'],
  },
  {
    answer: 'refused',
    kind: 'a line that may leave the shell in the main checkout, where only a later one of its ends lies there',
    lines: ['D=MAIN; [ -n "$X" ] && D=WORKTREE; cd "$D"'],
  },
  {
    answer: 'refused as unknown',
    kind: 'a line that may leave the shell in a folder it cannot know, where only a later one of its ends is unknown',
    lines: ['D="$(pick)"; [ -n "$X" ] && D=WORKTREE; cd "$D"'],
  },
  {
    answer: 'refused',
    kind: 'a folder below the home folder that a wrapper names',
    lines: ['env -C ~/MAIN git commit -am x', 'sudo -D ~/MAIN git commit -am x', 'env --chdir ~/MAIN git commit -am x'],
  },
  {
    answer: 'refused',
    kind: 'a command after one in a folder no file system holds',
    lines: [`git -C /${pipe('x', String.repeat(300))} log; git -C MAIN commit -am x`, "git -C $'/a\\x00b' log; git -C MAIN commit -am x"],
  },
];

/**
 * Lines that lose the shell's folder where the walk cannot read them (a script they source, an `eval` of a text it does
 * not know, a function that moves) and then name a folder again, as the Policy's fix for such a line says to.
 */
const SETTLED: readonly LineTable[] = [
  {
    answer: 'allowed',
    kind: 'a move to a folder it knows, after what may have moved the shell anywhere',
    lines: ['source .venv/bin/activate && cd WORKTREE && pytest', '. ./env.sh && cd WORKTREE && npm test', 'eval "$(fnm env)" && cd WORKTREE && npm test', 'go() { cd "$1"; }; go x && cd WORKTREE && ls', 'source .venv/bin/activate; cd WORKTREE && pytest'],
  },
  {
    answer: 'refused as unknown',
    kind: 'a command where a script it sources, or one it did not finish, may have left it',
    lines: ['source a && ls', 'source a || ls', 'source a && cd WORKTREE || ls', '[ -n "$X" ] && source a; ls', 'source a && cd sub && ls'],
  },
];

/**
 * A git command in the main checkout below 200 nested parts.
 */
const nestedCommit = (open: string, close: string) => {
  return `${pipe(open, String.repeat(200))}git -C MAIN commit -am x${pipe(close, String.repeat(200))}`;
};

/**
 * Lines that nest deeply, each with a command in the main checkout the line as written shows, well below what the call
 * stack holds: how much that is depends on what the process parsed before, so a line close to it is judged through the
 * bundled bin, one line per process (`cli.main-checkout-edges.test.ts`).
 */
const NESTED: readonly LineTable[] = [
  {
    answer: 'refused',
    kind: 'a command below hundreds of nested parts',
    lines: [nestedCommit('{ ', '; }'), nestedCommit('for x in a; do ', '; done'), nestedCommit('case x in a) ', ';; esac'), nestedCommit('a | { ', '; }')],
  },
];

/**
 * Lines refused though the shell runs them in the worktree: a child shell may see a variable the line set, since the
 * line alone cannot tell whether it is exported.
 */
const REFUSED_THOUGH_HARMLESS: readonly LineTable[] = [
  {
    answer: 'refused',
    kind: 'a child shell that names a variable the line set and did not export',
    lines: ['D=MAIN; sh -c \'git -C "$D" log\''],
  },
];

/**
 * Lines whose value the walk now reads from a declaration and that change it out of its sight afterwards: a folder that
 * was unknown before must not turn into the worktree's.
 */
const STILL_UNKNOWN: readonly LineTable[] = [
  {
    answer: 'refused as unknown',
    kind: 'an exported value changed where the walk cannot read it',
    lines: [
      'export D=WORKTREE; for D in MAIN; do git -C "$D" commit -am x; done',
      'export D=WORKTREE; f() { D=MAIN; }; f; git -C "$D" commit -am x',
      'export D=WORKTREE; read D <<< MAIN; git -C "$D" commit -am x',
      'export D=WORKTREE; while read D; do git -C "$D" commit -am x; done <<< MAIN',
      'export D=WORKTREE; printf -v D %s MAIN; git -C "$D" commit -am x',
      'export D=WORKTREE; source env.sh; cd WORKTREE; git -C "$D" commit -am x',
      'export D=WORKTREE; D=MAIN export D; git -C "$D" commit -am x',
      'export D=WORKTREE; declare "D[0]=MAIN"; git -C "$D" commit -am x',
    ],
  },
];

/**
 * Lines that stay in the worktree, whatever parts of them run.
 */
const ALLOWED: readonly LineTable[] = [
  {
    answer: 'allowed',
    kind: 'a line that stays in the worktree',
    lines: [
      'D=WORKTREE; sh -c "git -C $D log"',
      'D=WORKTREE; bash <<EOF\ngit -C $D log\nEOF',
      'D=WORKTREE; [ -n "$X" ] && export D=WORKTREE/projects; git -C "$D" log',
      'D=MAIN; D=WORKTREE; git -C "$D" log',
      'if [ -n "$X" ]; then D=WORKTREE; else D=WORKTREE/projects; fi; git -C "$D" log',
      'cd "$SOMEWHERE" && cd WORKTREE; git log',
      'cd MAIN && cd WORKTREE; git log',
      'cd MAIN && cd WORKTREE || exit 1; git log',
      'cd MAIN; cd WORKTREE || exit 1; git log',
      'export CI=1 NODE_ENV=test; npm test',
      'export A=1; export B=2; sh -c \'npm test\'; for f in a b c; do echo "$f"; done; ls',
      'set -euo pipefail; NAME=x; [ -d dist ] && rm -rf dist; mkdir -p dist && cd dist && ls',
      'while read -r line; do echo "$line"; done < notes.txt',
      'build() { echo building; }; build; ls',
      'unset CI; npm test',
    ],
  },
  {
    // From the home folder, which the shell makes of the `~`, these three steps lead out of the main checkout; from a
    // folder named `~` in the worktree they would lead into it.
    answer: 'allowed',
    kind: 'a git folder reached from the home folder env enters',
    lines: ['env -C ~ git -C ../../.. log'],
  },
  {
    answer: 'allowed',
    kind: 'a git folder reached from the home folder sudo enters',
    lines: ['sudo -D ~ git -C ../../.. log'],
  },
];

layer(SESSION_STATE_LAYER)('MAIN_CHECKOUT_COMMANDS_CONSTRUCTOR and the shells a line may leave, under both values of unknown', (it) => {
  it.effect.each([...STILL_REFUSED, ...NOW_REFUSED, ...STILL_UNKNOWN, ...SETTLED, ...NESTED, ...REFUSED_THOUGH_HARMLESS, ...ALLOWED])('answers $answer: $kind', ({ answer, lines }) => {
    return Effect.gen(function* () {
      const answers = yield* answersFor(lines);

      assert.deepStrictEqual(answers, allAnswered(lines, answer));
    });
  });
});
