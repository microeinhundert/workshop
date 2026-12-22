import { assert, describe, it } from '@effect/vitest';
import { Array, Function, MutableList, MutableRef, Number, Option, pipe, String } from 'effect';

import { commandLineWalk, possibleWalk } from '#src/features/invocation/model/invocations.ts';
import { parse } from '#src/features/parser/model/parse.ts';
import { limitReached, makeMeter, type Meter } from '#src/features/syntax/model/work-meter.ts';
import { TEST_LOCATION } from '#tests/helpers/invocation-summary.ts';
import { meteredReading } from '#tests/helpers/metered-walks.ts';

/**
 * Work no line of these tests spends.
 */
const PLENTY = 1_000_000_000;

/**
 * Four parts that may not run, each setting a variable of its own, after which a line may be in sixteen shells.
 */
const SIXTEEN_SHELLS = 'a && A=1; b && B=1; c && C=1; d && D=1; ';

/**
 * Lines with one long command, whose every word or part of a word each shell the line may be in reads again, by what
 * they are made of the given number of times.
 */
const LONG_COMMANDS: readonly {
  readonly kind: string;
  readonly line: (count: number) => string;
}[] = [
  {
    kind: 'expansions in one word',
    line: (count) => {
      return `ls ${pipe('$q', String.repeat(count))}`;
    },
  },
  {
    kind: 'expansions in quotes, handed to a shell through a pipe',
    line: (count) => {
      return `cat "${pipe('$q', String.repeat(count))}" | sh`;
    },
  },
  {
    kind: 'expansions in the value of a declaration',
    line: (count) => {
      return `export A=${pipe('$q', String.repeat(count))}`;
    },
  },
  {
    kind: 'expansions in a default',
    line: (count) => {
      return `ls \${a:-${pipe('$q', String.repeat(count))}}`;
    },
  },
  {
    kind: 'escaped characters',
    line: (count) => {
      return `ls ${pipe('\\a', String.repeat(count))}`;
    },
  },
  {
    kind: 'expansions in a heredoc for a shell',
    line: (count) => {
      return `sh <<E\n${pipe('$q', String.repeat(count))}\nE`;
    },
  },
  {
    kind: 'elements of an array',
    line: (count) => {
      return `declare x=(${pipe('$q ', String.repeat(count))})`;
    },
  },
  {
    kind: 'redirections of a group',
    line: (count) => {
      return `{ ls; } ${pipe('>$q ', String.repeat(count))}`;
    },
  },
];

/**
 * A meter without bounds that notes the work done each time it asks for the time, and those notes.
 */
const notingMeter = () => {
  const looks = MutableList.make<number>();

  const meter: Meter = makeMeter({
    isTimeUp: () => {
      MutableList.append(looks, PLENTY - MutableRef.get(meter.left));

      return false;
    },
    work: PLENTY,
  });

  return {
    looks,
    meter,
  };
};

/**
 * The most work a reading of a line does between two looks at the time, as a share of all it does.
 */
const longestStep = (line: string) => {
  const { looks, meter } = notingMeter();

  const { script } = parse(line, {
    backticks: 'text',
    meter,
  });

  commandLineWalk(script, TEST_LOCATION, meter);
  possibleWalk(script, TEST_LOCATION, meter);

  const done = MutableList.toArray(looks);

  const steps = Array.zipWith(Array.drop(done, 1), done, (later, earlier) => {
    return later - earlier;
  });

  return Array.reduce(steps, 0, Number.max) / (PLENTY - MutableRef.get(meter.left));
};

/**
 * The work the walk of a line as it is written takes, without its parse.
 */
const walkCost = (line: string) => {
  const meter = makeMeter({
    isTimeUp: Function.constFalse,
    work: PLENTY,
  });

  commandLineWalk(parse(line).script, TEST_LOCATION, meter);

  return PLENTY - MutableRef.get(meter.left);
};

describe('The steps of a reading', () => {
  it.each(LONG_COMMANDS)('takes what each shell reads of a command, part by part: $kind', ({ line }) => {
    const oneShell = meteredReading(line(1000), PLENTY).spent;
    const sixteenShells = meteredReading(String.concat(SIXTEEN_SHELLS, line(1000)), PLENTY).spent;

    // A part takes a shell about two microseconds, fifty units and more; the parse and the line as it is written take
    // what they take from one shell.
    assert.isAbove((sixteenShells - oneShell) / 1000, 15 * 50);
  });

  it.each([
    {
      kind: 'the items of a for',
      line: (word: string) => {
        return `for i in ${word}; do ls; done`;
      },
    },
    {
      kind: 'the word of a case',
      line: (word: string) => {
        return `case ${word} in a) ls;; esac`;
      },
    },
  ])('takes the parts of the words a compound command holds itself: $kind', ({ line }) => {
    const one = walkCost(line(`"${pipe('$q', String.repeat(1000))}"`));
    const two = walkCost(line(`"${pipe('$q', String.repeat(2000))}"`));

    assert.isAtLeast((two - one) / 1000, 50);
  });

  it('takes what a shell reads of a command once more, for the script the command gives the shell it is piped into', () => {
    const word = `"${pipe('$q', String.repeat(1000))}"`;

    const piped = meteredReading(`${SIXTEEN_SHELLS}cat ${word} | wc`, PLENTY).spent;
    const fed = meteredReading(`${SIXTEEN_SHELLS}cat ${word} | sh`, PLENTY).spent;

    assert.isAbove((fed - piped) / 1000, 16 * 50);
  });

  it.each(LONG_COMMANDS)('looks at the time between two shells a command is walked from: $kind', ({ line }) => {
    assert.isBelow(longestStep(String.concat(SIXTEEN_SHELLS, line(5000))), 0.12);
  });

  it('leaves out the shells it has not walked a command from once the time is up', () => {
    const line = `${SIXTEEN_SHELLS}ls ${pipe('$q', String.repeat(5000))}`;
    const { script } = parse(line);
    const time = MutableRef.make(0);

    const meter = makeMeter({
      isTimeUp: () => {
        return MutableRef.incrementAndGet(time) > 4;
      },
      work: PLENTY,
    });

    const { invocations } = possibleWalk(script, TEST_LOCATION, meter);

    const longest = Array.filter(invocations, ({ values }) => {
      return pipe(values, Array.flatten, Array.contains(Option.some('ls')));
    });

    assert.deepStrictEqual(Option.map(limitReached(meter), Function.constant('reached')), Option.some('reached'));
    assert.isAbove(longest.length, 0);
    assert.isBelow(longest.length, 16);
  });
});
