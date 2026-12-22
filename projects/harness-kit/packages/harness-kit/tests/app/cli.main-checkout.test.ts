import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, pipe, String } from 'effect';

import { bundledAnswer, BY_DEFAULT, FORBIDDEN } from '#tests/helpers/main-checkout-bin.ts';

/**
 * How long the hook may take to answer: well inside the 10 s after which `main-checkout-commands` fails open, and what
 * it had found, or another Policy of the same process, is lost.
 */
const ANSWER_TIME = Duration.seconds(8);

/**
 * How long a case may run: one bundled hook run per value of `unknown`, on a loaded machine.
 */
const CASE_TIMEOUT = 60_000;

/**
 * A script as the text of a double-quoted word.
 */
const quoted = (script: string) => {
  return String.replaceAll(script, /[\\"$`]/gu, '\\$&');
};

/**
 * Four levels of `sh -c`, each after four parts that may not run, so that a walk of every shell multiplies by sixteen
 * a level.
 */
const NESTED_SCRIPTS = Array.reduce(Array.range(1, 4), 'A=1', (script, level) => {
  const forks = Array.map(Array.range(1, 4), (index) => {
    return `((x)) && V${level}${index}=1; `;
  });

  return `${Array.join(forks, '')}sh -c "${quoted(script)}"`;
});

/**
 * Four parts that may not run, each setting a variable of its own, after which the line may be in sixteen shells.
 */
const SIXTEEN_SHELLS = 'a && A=1; b && B=1; c && C=1; d && D=1; ';

/**
 * The given number of texts, each made from its index.
 */
const numbered = (count: number, text: (index: number) => string, separator: string) => {
  return pipe(Array.range(1, count), Array.map(text), Array.join(separator));
};

/**
 * A variable set to a text and doubled the given number of times, then used.
 */
const doubled = (text: string, times: number, use: string) => {
  return `A='${text}'; ${pipe('A=$A$A; ', String.repeat(times))}${use}`;
};

/**
 * A line that never closes a bracket, whose every failure the parser once copied to the next.
 */
const FAILURES = doubled(')', 19, 'sh -c "$A"');

/**
 * Lines that once kept the Policy from answering in time, or stopped its walk, each with a commit in the main checkout
 * (`COMMIT`) that the line as written shows within the bound of its reading.
 */
const REACHING_LINES: readonly {
  readonly kind: string;
  readonly line: string;
}[] = [
  {
    kind: 'after scripts nested in scripts',
    line: `${NESTED_SCRIPTS}; COMMIT`,
  },
  {
    kind: 'after fifteen hundred parts that may not run',
    line: `${numbered(
      1500,
      (index) => {
        return `[ -f f${index} ] && X${index}=$(cat f${index})`;
      },
      '\n',
    )}\nCOMMIT`,
  },
  {
    kind: 'after text that doubles until it is a script of its own',
    line: `${doubled('ls;', 16, 'sh -c "$A"')}; COMMIT`,
  },
  {
    kind: 'below 320 nested groups',
    line: `${pipe('{ ', String.repeat(320))}COMMIT${pipe('; }', String.repeat(320))}`,
  },
  {
    kind: 'for which env sets fifteen thousand variables',
    line: `env ${numbered(
      15_000,
      (index) => {
        return `A${index}=1`;
      },
      ' ',
    )} COMMIT`,
  },
];

/**
 * Lines past the bound of a reading, some with a commit in the main checkout after what they cost.
 */
const COSTLY_LINES: readonly {
  readonly kind: string;
  readonly line: string;
}[] = [
  {
    kind: 'an eval of text that doubles',
    line: `${doubled('ls;', 18, 'eval "$A"')}; COMMIT`,
  },
  {
    kind: 'an eval of env words that double',
    line: `S='env ${numbered(
      700,
      (index) => {
        return `V${index}=`;
      },
      ' ',
    )} ls;'; ${pipe('S=$S$S; ', String.repeat(8))}eval "$S"; COMMIT`,
  },
  {
    kind: 'redirections from a deep folder only the second reading knows',
    line: `${doubled('a/', 12, 'export B=$A;')} R='>a '; ${pipe('R=$R$R; ', String.repeat(13))}cd "$B"; sh -c "$R"`,
  },
  {
    kind: 'a script of failures alone',
    line: FAILURES,
  },
  {
    kind: 'names of thousands of characters in shells told apart',
    line: `N=x; ${pipe('N=$N$N; ', String.repeat(16))}export "$N=1"; ${numbered(
      8,
      (index) => {
        return `local A${index}=1`;
      },
      ' && ',
    )}`,
  },
  {
    kind: 'heredocs in substitutions, each read ahead',
    line: `${pipe('cat <<A $(', String.repeat(24))}ls${pipe(')', String.repeat(24))}; COMMIT`,
  },
  {
    kind: 'a word of a hundred thousand expansions in each of sixteen shells',
    line: `${SIXTEEN_SHELLS}cat "${pipe('$q', String.repeat(112_000))}" | sh`,
  },
];

/**
 * What the refusal of a line that reaches the main checkout says.
 */
const REACHES = /runs in the main checkout/u;

/**
 * What the refusal of a line past a bound says: the work, or, on a machine under load, the time.
 */
const PAST_A_BOUND = /costs too much to read|takes too long to read/u;

/**
 * What the refusal of a line says under `unknown: "refuse"`, where the first reading may answer sooner, with what it
 * cannot judge.
 */
const REFUSED = /runs in the main checkout|so the Policy cannot tell whether it reaches the main checkout/u;

/**
 * What the refusal of the other Policy says.
 */
const FORBIDS = /That word is forbidden here\./u;

/**
 * What a line is refused with, by default and with `unknown` set to `refuse`.
 */
interface Refusals {
  readonly byDefault: RegExp;
  readonly refusing: RegExp;
}

/**
 * Asserts that the bundled hook refuses a line in time under both values of `unknown`, with the given reasons. A hook
 * that fails ends with the same exit code as one that refuses, so each run is told by its reason too.
 */
const assertRefused = Effect.fnUntraced(function* (line: string, { byDefault, refusing }: Refusals) {
  const allowed = yield* bundledAnswer(line, BY_DEFAULT);

  const refused = yield* bundledAnswer(line, {
    ...BY_DEFAULT,
    unknown: 'refuse',
  });

  assert.match(allowed.run.stderr, byDefault);
  assert.match(refused.run.stderr, refusing);
  assert.deepStrictEqual([allowed.run.exitCode, refused.run.exitCode], [2, 2]);
  assert.isTrue(Duration.isLessThan(Duration.max(allowed.ran, refused.ran), ANSWER_TIME), `the bin ran ${Duration.format(allowed.ran)}, then ${Duration.format(refused.ran)}`);
});

// A live clock, since the runs are timed on it.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('Bundled bin and main-checkout-commands', (it) => {
  it.effect.each(REACHING_LINES)(
    'refuses a commit in the main checkout in time: one $kind',
    ({ line }) => {
      return assertRefused(line, {
        byDefault: REACHES,
        refusing: REFUSED,
      });
    },
    CASE_TIMEOUT,
  );

  it.effect.each(COSTLY_LINES)(
    'refuses a line past a bound in time: $kind',
    ({ line }) => {
      return assertRefused(line, {
        byDefault: PAST_A_BOUND,
        refusing: REFUSED,
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'leaves another Policy of the process its time: a line it refuses, after what costs the reading all it may',
    () => {
      return assertRefused(`${FAILURES}; ${FORBIDDEN}`, {
        byDefault: FORBIDS,
        refusing: FORBIDS,
      });
    },
    CASE_TIMEOUT,
  );
});
