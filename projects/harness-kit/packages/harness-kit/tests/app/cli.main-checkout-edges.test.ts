import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, pipe, RegExp, String } from 'effect';

import { bundledAnswer, BY_DEFAULT, type PolicySettings } from '#tests/helpers/main-checkout-bin.ts';

/**
 * How long a case may run: a bundled hook run or two, on a loaded machine.
 */
const CASE_TIMEOUT = 60_000;

/**
 * The Policy with `unknown: "refuse"`.
 */
const REFUSING: PolicySettings = {
  ...BY_DEFAULT,
  unknown: 'refuse',
};

/**
 * The Policy with a fail mode that refuses what it could not decide.
 */
const CLOSED: PolicySettings = {
  ...BY_DEFAULT,
  failMode: 'closed',
};

/**
 * The Policy beside one that reads the same line without a bound.
 */
const BESIDE_READER: PolicySettings = {
  ...BY_DEFAULT,
  besideReader: true,
};

/**
 * What the refusal of a line that reaches the main checkout says.
 */
const REACHES = 'runs in the main checkout';

/**
 * What the refusal of a line past what the parser holds says.
 */
const NESTS = 'nests too deeply or grows too long to read';

/**
 * A commit in the main checkout, nested the given number of times in what the two texts open and close.
 */
const nested = (depth: number, open: string, close: string) => {
  return `${pipe(open, String.repeat(depth))}COMMIT${pipe(close, String.repeat(depth))}`;
};

/**
 * The shapes a line nests by, each at a depth past what the call stack holds in a process that has parsed nothing
 * before: the parser itself overflows on each, before any walk, so that the line has no command to judge.
 */
const PAST_THE_PARSER = [
  {
    kind: 'groups',
    line: nested(900, '{ ', '; }'),
  },
  {
    kind: 'groups after a pipe',
    line: nested(500, 'a | { ', '; }'),
  },
  {
    kind: 'groups after &&',
    line: nested(500, 'a && { ', '; }'),
  },
  {
    kind: 'subshells',
    line: nested(800, '( ', ' )'),
  },
  {
    kind: 'loops',
    line: nested(700, 'for x in a; do ', '; done'),
  },
  {
    kind: 'arms',
    line: nested(700, 'case x in a) ', ';; esac'),
  },
  {
    kind: 'function bodies',
    line: nested(600, 'f() { ', '; }'),
  },
  {
    kind: 'substitutions',
    line: nested(220, 'ls $(', ')'),
  },
  {
    kind: 'substitutions in quotes',
    line: nested(200, 'ls "$(', ')"'),
  },
  {
    kind: 'substitutions in the default of a parameter',
    line: nested(180, 'echo ${a:-$(', ')}'),
  },
  {
    kind: 'process substitutions',
    line: nested(260, 'cat <(', ')'),
  },
  {
    kind: 'a script of sh -c, whose own parse overflows',
    line: `sh -c '${nested(900, '{ ', '; }')}'`,
  },
  {
    kind: 'a heredoc delimiter of forty thousand characters, too long for a pattern',
    line: `cat <<${pipe('E', String.repeat(40_000))}; COMMIT\nx`,
  },
];

/**
 * The words of a command, the given number of them.
 */
const words = (count: number) => {
  return pipe('a ', String.repeat(count));
};

/**
 * Lines the parser once read as ones that run nothing, each with a commit in the main checkout it now finds.
 */
const READ_WHOLE = [
  {
    kind: 'thousands of words after a heredoc opener',
    line: `cat <<E ; COMMIT ${words(3807)}\nx\nE`,
  },
  {
    kind: 'thousands of words after a heredoc opener, the commit before it',
    line: `COMMIT; cat > f <<E && git add ${words(3810)}\nx\nE`,
  },
  {
    kind: 'thousands of words after a heredoc opener in a substitution',
    line: `COMMIT; ls $(cat <<E ${words(3787)}\nx\nE\n)`,
  },
  {
    kind: 'a no-break space in the line of a heredoc opener',
    line: "cat <<'E' > f\u00A0\nx\nE\nCOMMIT",
  },
  {
    kind: 'a no-break space',
    line: 'COMMIT; ls\u00A0-l',
  },
  {
    kind: 'a form feed',
    line: "COMMIT; sh -c $'ls \\f'",
  },
];

/**
 * Lines that go where the file system takes no process, as far as the Policy can tell from here, and nowhere else.
 */
const UNRESOLVED = [
  {
    kind: 'a folder without permissions',
    line: 'cd UNENTERED/locked/link; git commit',
  },
  {
    kind: 'a folder without permissions, which the line gives back before it enters it',
    line: 'chmod 755 UNENTERED/locked; cd UNENTERED/locked/link && git commit',
  },
  {
    kind: 'a link to itself',
    line: 'cd UNENTERED/loop && git log',
  },
  {
    kind: 'a folder below a file',
    line: 'cd UNENTERED/file/below && ls',
  },
  {
    kind: 'a name past what a file system holds',
    line: `cd /${pipe('x', String.repeat(300))} && ls`,
  },
  {
    kind: 'a name with a NUL',
    line: "cd $'/a\\x00b' && git commit",
  },
];

/**
 * Asserts that the bundled hook refuses a line under the given settings, for the given reason.
 */
const assertRefused = Effect.fnUntraced(function* (line: string, settings: PolicySettings, reason: string) {
  const { run } = yield* bundledAnswer(line, settings);

  assert.include(run.stderr, reason);
  assert.strictEqual(run.exitCode, 2);
});

layer(NodeServices.layer, {
  excludeTestServices: true,
})('Bundled bin and main-checkout-commands, one line per process', (it) => {
  it.effect.each(PAST_THE_PARSER)(
    'refuses a line that overflows the parser, by default and with unknown set to refuse: $kind',
    ({ line }) => {
      return Effect.gen(function* () {
        yield* assertRefused(line, BY_DEFAULT, NESTS);
        yield* assertRefused(line, REFUSING, NESTS);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect.each([
    {
      depth: 340,
    },
    {
      depth: 360,
    },
    {
      depth: 370,
    },
    {
      depth: 380,
    },
    {
      depth: 400,
    },
  ])(
    'refuses a commit nested $depth groups after a pipe deep, close to where the parser stops: for the commit, or for the nesting',
    ({ depth }) => {
      return Effect.gen(function* () {
        const { run } = yield* bundledAnswer(nested(depth, 'a | { ', '; }'), BY_DEFAULT);

        assert.match(run.stderr, new RegExp.RegExp(`${REACHES}|${NESTS}`, 'u'));
        assert.strictEqual(run.exitCode, 2);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect.each(READ_WHOLE)(
    'refuses a line for the commit it finds in it, alone and beside a Policy that reads without a bound: $kind',
    ({ line }) => {
      return Effect.gen(function* () {
        yield* assertRefused(line, BY_DEFAULT, REACHES);
        yield* assertRefused(line, BESIDE_READER, REACHES);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'allows a harmless line with a no-break space in it',
    () => {
      return Effect.gen(function* () {
        const { run } = yield* bundledAnswer('ls\u00A0-l', REFUSING);

        assert.deepStrictEqual([run.exitCode, run.stderr], [0, '']);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect.each(UNRESOLVED)(
    'leaves a line to its fail mode where it cannot tell a folder: $kind',
    ({ line }) => {
      return Effect.gen(function* () {
        const { run } = yield* bundledAnswer(line, BY_DEFAULT);

        assert.strictEqual(run.exitCode, 0);
        assert.include(run.stderr, 'policy_failed_open');
        yield* assertRefused(line, CLOSED, 'main-checkout-commands could not decide');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect.each(UNRESOLVED)(
    'judges what follows such a folder all the same: $kind',
    ({ line }) => {
      return assertRefused(Array.join([line, 'COMMIT'], '; '), BY_DEFAULT, REACHES);
    },
    CASE_TIMEOUT,
  );
});
