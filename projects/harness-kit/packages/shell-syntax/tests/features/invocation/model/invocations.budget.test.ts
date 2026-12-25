import { assert, describe, it } from '@effect/vitest';
import { Array, Function, Option, pipe, String } from 'effect';

import { meteredReading } from '#tests/helpers/metered-walks.ts';

/**
 * How long a reading may take before its test fails: far above what its bound allows, so that a busy machine does not
 * fail it, and far below what one without a bound takes on these lines.
 */
const PATIENCE = 20_000;

/**
 * The work a costly line may take here: a third of what the Policy gives a line, which each of them costs many times.
 */
const BOUND = 10_000_000;

/**
 * Work no line of these tests spends.
 */
const PLENTY = 1_000_000_000;

/**
 * The parts of a line joined by a separator, `; ` unless given, each made from its index.
 */
const parts = (count: number, part: (index: number) => string, separator = '; ') => {
  return pipe(Array.range(0, count - 1), Array.map(part), Array.join(separator));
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
 * A variable set to a text and doubled the given number of times, then used.
 */
const doubled = (text: string, times: number, use: string) => {
  return `A='${text}'; ${pipe('A=$A$A; ', String.repeat(times))}${use}`;
};

/**
 * Lines that cost far more than their length, by what costs it.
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
    kind: 'nested heredocs into a shell',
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
    kind: 'an eval of a text that doubles, which the line as written runs',
    line: doubled('ls;', 18, 'eval "$A"'),
  },
  {
    kind: 'a script that doubles, handed to a child shell',
    line: doubled('ls;', 18, 'sh -c "$A"'),
  },
  {
    kind: 'a script of failures alone',
    line: doubled(')', 17, 'sh -c "$A"'),
  },
  {
    kind: 'redirections from a folder thousands of segments deep',
    line: `${doubled('a/', 12, 'export B=$A;')} R='>a '; ${pipe('R=$R$R; ', String.repeat(13))}cd "$B"; sh -c "$R"`,
  },
  {
    kind: 'a variable whose name is thousands of characters long, in shells told apart',
    line: `N=x; ${pipe('N=$N$N; ', String.repeat(16))}export "$N=1"; ${parts(
      8,
      (index) => {
        return `local A${index}=1`;
      },
      ' && ',
    )}`,
  },
  {
    kind: 'a thousand variables, held by two shells told apart at every part that may not run',
    line: `${parts(
      1000,
      (index) => {
        return `V${index}=v${index}`;
      },
      ' ',
    )}; ${pipe('x && W=1; W=0; ', String.repeat(200))}`,
  },
  {
    kind: 'hundreds of variables, held by shells past sixteen joined at every part that may not run',
    line: `${parts(
      400,
      (index) => {
        return `V${index}=v${index}`;
      },
      ' ',
    )}; ${forks(0)}; ${parts(80, (index) => {
      return `x && W=${index}`;
    })}`,
  },
  {
    kind: 'functions defined in functions, each looked through for what moves the shell',
    line: `${parts(
      300,
      (index) => {
        return `f${index}() {`;
      },
      ' ',
    )} ls${pipe('; }', String.repeat(300))}`,
  },
  {
    kind: 'a value of thousands of characters, read by one command after another',
    line: doubled('x', 14, pipe('ls "$A"; ', String.repeat(1000))),
  },
  {
    kind: 'heredocs in substitutions on the line that opens them, each read ahead',
    line: `${pipe('cat <<A $(', String.repeat(24))}ls${pipe(')', String.repeat(24))}`,
  },
  {
    kind: 'heredocs that never close',
    line: `cat ${pipe('<<A ', String.repeat(1000))}`,
  },
  {
    kind: 'brackets that never close',
    line: pipe('((;', String.repeat(5000)),
  },
];

/**
 * Lines whose cost grows with their length, each made for a count, that a reading which looks through a list for every
 * element of another, or copies a text for every part of it, makes grow with the square of it.
 */
const PROPORTIONAL: readonly {
  readonly kind: string;
  readonly line: (count: number) => string;
}[] = [
  {
    kind: 'variables env sets for a command',
    line: (count) => {
      return `env ${parts(
        count,
        (index) => {
          return `A${index}=1`;
        },
        ' ',
      )} git log`;
    },
  },
  {
    kind: 'variables env sets for a script',
    line: (count) => {
      return `env ${parts(
        count,
        (index) => {
          return `A${index}=1`;
        },
        ' ',
      )} sh -c 'git log'`;
    },
  },
  {
    kind: 'braced expansions',
    line: (count) => {
      return `echo ${pipe(`\${a} `, String.repeat(count))}`;
    },
  },
  {
    kind: 'heredocs one line opens',
    line: (count) => {
      return `cat ${pipe('<<A ', String.repeat(count / 20))}\n${pipe('A\n', String.repeat(count / 20))}`;
    },
  },
];

describe('A reading and the work it may cost', () => {
  it.each(COSTLY)(
    'stops at its bound: $kind',
    ({ line }) => {
      assert.deepStrictEqual(
        Option.map(meteredReading(line, BOUND).limit, ({ bound }) => {
          return bound;
        }),
        Option.some('work'),
      );
    },
    PATIENCE,
  );

  it.each(PROPORTIONAL)('costs about twice as much for twice as many: $kind', ({ line }) => {
    const one = meteredReading(line(2000), PLENTY).spent;
    const two = meteredReading(line(4000), PLENTY).spent;

    assert.isBelow(two / one, 2.5);
  });

  it('costs each shell the text of a command it is walked from', () => {
    const text = parts(200, (index) => {
      return `npm run step-${index}`;
    });

    const alone = meteredReading(text, PLENTY).spent;
    const shells = meteredReading(`${forks(0)}; ${text}`, PLENTY).spent;

    // Two of the readings' three parts, the parse and the line as written, take what they take from one shell.
    assert.isAbove(shells / alone, 5);
  });

  it('leaves out what it has not walked once it stops', () => {
    const line = 'ls; ls; ls; ls';
    const { spent, written } = meteredReading(line, PLENTY);

    assert.strictEqual(written.invocations.length, 4);
    assert.isBelow(meteredReading(line, spent / 2).written.invocations.length, 4);
    assert.isTrue(Option.isNone(meteredReading(line, spent).limit));
  });

  it('reads whole what a line an agent writes costs, many times over: a long script, a few parts that may not run, a long heredoc', () => {
    const script = parts(400, (index) => {
      return `npm run step-${index} --silent`;
    });

    const lines = [
      script,
      `${forks(0)}; ${script}`,
      nested(2, (inner) => {
        return `sh -c "${quoted(inner)}"`;
      }),
      `cat > notes.ts <<'EOF'\n${pipe(`const a = \`\${b}\`; // (x) {y} "z"\n`, String.repeat(6000))}EOF`,
    ];

    assert.deepStrictEqual(
      Array.map(lines, (line) => {
        return Option.isNone(meteredReading(line, BOUND).limit);
      }),
      Array.map(lines, Function.constTrue),
    );
  });

  it('walks nested substitutions once for all shells', () => {
    const line = Array.reduce(Array.range(1, 12), 'ls', (inner, level) => {
      return `${forks(level)}; echo $(${inner})`;
    });

    const { limit, possible } = meteredReading(line, BOUND);

    assert.isTrue(Option.isNone(limit));
    assert.isAtMost(possible.invocations.length, 13 * 16);
  });
});
