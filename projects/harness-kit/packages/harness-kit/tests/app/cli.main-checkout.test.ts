import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, pipe, String } from 'effect';

import { hookPayloadOf } from '#src/features/testing/lib/hook-payloads.ts';
import { runBundledBinTimedIn } from '#tests/helpers/bundled-bin.ts';
import { configProject } from '#tests/helpers/config-files.ts';
import { repositoryWithWorktree } from '#tests/helpers/git-checkout.ts';
import { bashIn } from '#tests/helpers/protected-project.ts';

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
 * What another Policy of the process refuses, whatever else the line does.
 */
const FORBIDDEN = 'forbidden-word';

/**
 * A configuration with a Policy that refuses {@link FORBIDDEN}, listed first so that its reason is the one shown, and
 * `main-checkout-commands` under the given value of `unknown`.
 */
const configWith = (unknown: 'allow' | 'refuse') => {
  return unindent`
    import { DecisionSchema, defineConfig, type HookInput } from '@microeinhundert/harness-kit';
    import { Duration, Effect, Option } from '@microeinhundert/harness-kit/effect';

    const isForbidden = (input: HookInput): boolean => {
      return input._tag === 'PreToolUse' && Option.exists(input.toolInput.command, (command) => command.includes('${FORBIDDEN}'));
    };

    export default defineConfig({
      policies: [
        {
          events: ['PreToolUse'],
          failMode: 'closed',
          id: 'no-forbidden-word',
          run: (input: HookInput) => {
            if (isForbidden(input)) {
              return Effect.succeed(DecisionSchema.cases.Deny.make({ fix: 'Leave it out.', reason: 'That word is forbidden here.' }));
            }

            return Effect.succeed(DecisionSchema.cases.Allow.make({}));
          },
          timeout: Duration.seconds(10),
          tools: ['Bash'],
        },
        { id: 'main-checkout-commands', options: { unknown: '${unknown}' }, use: 'main-checkout-commands' },
      ],
    });
  `;
};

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
 * What the refusal of a line says that a reading of it, within its bound, shows to reach the main checkout.
 */
const REACHES = 'runs in the main checkout';

/**
 * What the refusal of a line past a bound says.
 */
const COSTS = 'costs too much to read';

/**
 * Lines that kept the Policy from answering in time once, or stopped its walk, with why it refuses each: `COMMIT`
 * stands for a commit in the main checkout, which the line as written shows wherever a reading of it stays within its
 * bound.
 */
const COSTLY_LINES: readonly {
  readonly because: string;
  readonly kind: string;
  readonly line: string;
}[] = [
  {
    because: REACHES,
    kind: 'a commit after scripts nested in scripts',
    line: `${NESTED_SCRIPTS}; COMMIT`,
  },
  {
    because: REACHES,
    kind: 'a commit after fifteen hundred parts that may not run',
    line: `${numbered(
      1500,
      (index) => {
        return `[ -f f${index} ] && X${index}=$(cat f${index})`;
      },
      '\n',
    )}\nCOMMIT`,
  },
  {
    because: REACHES,
    kind: 'a commit after text that doubles until it is a script of its own',
    line: `${doubled('ls;', 16, 'sh -c "$A"')}; COMMIT`,
  },
  {
    because: REACHES,
    kind: 'a commit below 320 nested groups',
    line: `${pipe('{ ', String.repeat(320))}COMMIT${pipe('; }', String.repeat(320))}`,
  },
  {
    because: REACHES,
    kind: 'a commit env sets fifteen thousand variables for',
    line: `env ${numbered(
      15_000,
      (index) => {
        return `A${index}=1`;
      },
      ' ',
    )} COMMIT`,
  },
  {
    because: COSTS,
    kind: 'a commit after an eval of text that doubles',
    line: `${doubled('ls;', 18, 'eval "$A"')}; COMMIT`,
  },
  {
    because: COSTS,
    kind: 'a commit after an eval of env words that double',
    line: `S='env ${numbered(
      700,
      (index) => {
        return `V${index}=`;
      },
      ' ',
    )} ls;'; ${pipe('S=$S$S; ', String.repeat(8))}eval "$S"; COMMIT`,
  },
  {
    because: COSTS,
    kind: 'redirections from a deep folder only the second reading knows',
    line: `${doubled('a/', 12, 'export B=$A;')} R='>a '; ${pipe('R=$R$R; ', String.repeat(13))}cd "$B"; sh -c "$R"`,
  },
  {
    because: COSTS,
    kind: 'a script of failures alone',
    line: FAILURES,
  },
  {
    because: COSTS,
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
    because: COSTS,
    kind: 'heredocs in substitutions, each read ahead',
    line: `${pipe('cat <<A $(', String.repeat(24))}ls${pipe(')', String.repeat(24))}; COMMIT`,
  },
];

/**
 * What the bundled hook answers a Bash call from a linked worktree under the given value of `unknown`, with how long it
 * ran.
 */
const answered = Effect.fnUntraced(function* (line: string, unknown: 'allow' | 'refuse') {
  const { main, worktree } = yield* repositoryWithWorktree(false);

  const project = yield* configProject({
    'harness.config.ts': configWith(unknown),
  });

  return yield* runBundledBinTimedIn(project, ['hook', 'PreToolUse'], hookPayloadOf(bashIn(worktree, String.replaceAll(line, 'COMMIT', `git -C ${main} commit`))));
});

/**
 * Asserts that the bundled hook refuses a line in time under both values of `unknown`, by default for the given reason;
 * under `refuse` the first reading may answer sooner, with what it cannot judge.
 */
const assertRefused = Effect.fnUntraced(function* (line: string, reason: string) {
  const byDefault = yield* answered(line, 'allow');
  const refusing = yield* answered(line, 'refuse');

  assert.deepStrictEqual([byDefault.run.exitCode, refusing.run.exitCode], [2, 2], byDefault.run.stderr);
  assert.include(byDefault.run.stderr, reason);
  assert.isTrue(Duration.isLessThan(Duration.max(byDefault.ran, refusing.ran), ANSWER_TIME), `the bin ran ${Duration.format(byDefault.ran)}, then ${Duration.format(refusing.ran)}`);
});

// A live clock, since the runs are timed on it.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('Bundled bin and main-checkout-commands', (it) => {
  it.effect.each(COSTLY_LINES)(
    'refuses in time, as a line that $because: $kind',
    ({ because, line }) => {
      return assertRefused(line, because);
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'leaves another Policy of the process its time: a line it refuses, after what costs the reading all it may',
    () => {
      return assertRefused(`${FAILURES}; ${FORBIDDEN}`, 'That word is forbidden here.');
    },
    CASE_TIMEOUT,
  );
});
