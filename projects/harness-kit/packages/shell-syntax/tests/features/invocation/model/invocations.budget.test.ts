import { assert, describe, it } from '@effect/vitest';
import { Array, Function, pipe, String } from 'effect';

import { walked } from '#tests/helpers/possible-folders.ts';

/**
 * How long a walk may take before its test fails: far above the walk's own bound, so that a busy machine does not fail
 * it, and far below what a walk without one takes on these lines.
 */
const PATIENCE = 5000;

/**
 * The parts of a line joined by `; `, each made from its index.
 */
const parts = (count: number, part: (index: number) => string) => {
  return pipe(Array.range(0, count - 1), Array.map(part), Array.join('; '));
};

/**
 * Four parts that may not run and find no command, each setting a variable of its own: sixteen shells.
 */
const forks = (level: number) => {
  return parts(4, (index) => {
    return `((x)) && V${level}${index}=1`;
  });
};

/**
 * A script nested the given number of times, each level through the given way of running a script, after four parts
 * that may not run.
 */
const nested = (levels: number, run: (script: string, level: number) => string) => {
  return Array.reduce(Array.range(1, levels), 'A=1', (script, level) => {
    return `${forks(level)}; ${run(script, level)}`;
  });
};

/**
 * A script as the text of a double-quoted word.
 */
const quoted = (script: string) => {
  return String.replaceAll(script, /[\\"$`]/gu, '\\$&');
};

/**
 * Lines that cost far more than their length: scripts nested in scripts, each walked from sixteen shells, many parts
 * that may not run, and text that doubles.
 */
const COSTLY: readonly {
  readonly kind: string;
  readonly line: string;
}[] = [
  {
    kind: 'nested sh -c that find no command',
    line: nested(7, (script) => {
      return `sh -c "${quoted(script)}"`;
    }),
  },
  {
    kind: 'nested eval',
    line: nested(7, (script) => {
      return `eval "${quoted(script)}"`;
    }),
  },
  {
    kind: 'nested heredocs',
    line: nested(8, (script, level) => {
      return `\nsh <<'E${level}'\n${script}\nE${level}\n`;
    }),
  },
  {
    kind: 'scripts piped into sh',
    line: nested(7, (script) => {
      return `echo "${quoted(script)}" | sh`;
    }),
  },
  {
    kind: 'thousands of parts that may not run',
    line: parts(3000, (index) => {
      return `[ -f f${index} ] && X${index}=$(cat f${index})`;
    }),
  },
  {
    kind: 'thousands of commands in one derived script',
    line: `${forks(0)}; sh -c '${parts(20_000, (index) => {
      return `ls ${index}`;
    })}'`,
  },
  {
    kind: 'a variable that doubles, handed to a child shell',
    line: `A='ls;'; ${parts(40, Function.constant('A=$A$A'))}; sh -c "$A"`,
  },
  {
    kind: 'thousands of arms, whose shells together hold thousands of variables',
    line: `case $X in ${pipe(
      Array.range(1, 4000),
      Array.map((index) => {
        return `a${index}) V${index}=1;;`;
      }),
      Array.join(' '),
    )} esac`,
  },
];

describe('possibleWalk and its budget', () => {
  it.each(COSTLY)(
    'stops, and says it read the line in part: $kind',
    ({ line }) => {
      assert.isTrue(walked(line).partial);
    },
    PATIENCE,
  );

  it('leaves a script unparsed whose text alone costs more than the budget has left', () => {
    const doubled = parts(16, Function.constant('A=$A$A'));
    const { derived, partial } = walked(`A='ls;'; ${doubled}; sh -c "$A"`);

    assert.strictEqual(derived.length, 0);
    assert.isTrue(partial);
  });

  it('reads whole what a line an agent writes costs: a long script, a few parts that may not run, scripts in scripts', () => {
    const script = parts(400, (index) => {
      return `npm run step-${index} --silent`;
    });

    assert.isFalse(walked(script).partial);
    assert.isFalse(walked(`${forks(0)}; ${script}`).partial);
    assert.isFalse(
      walked(
        nested(2, (inner) => {
          return `sh -c "${quoted(inner)}"`;
        }),
      ).partial,
    );
  });

  it('walks nested substitutions once for all shells', () => {
    const line = Array.reduce(Array.range(1, 12), 'ls', (inner, level) => {
      return `${forks(level)}; echo $(${inner})`;
    });

    const { invocations, partial } = walked(line);

    assert.isFalse(partial);
    assert.isAtMost(invocations.length, 13 * 16);
  });
});
