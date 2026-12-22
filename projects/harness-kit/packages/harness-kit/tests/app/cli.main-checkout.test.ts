import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { writeFiles } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, pipe, String } from 'effect';

import { hookPayloadOf } from '#src/features/testing/lib/hook-payloads.ts';
import { runBundledBinTimedIn } from '#tests/helpers/bundled-bin.ts';
import { repositoryWithWorktree } from '#tests/helpers/git-checkout.ts';
import { bashIn } from '#tests/helpers/protected-project.ts';

/**
 * The time a Policy has to decide: past it `main-checkout-commands` fails open, and what it had found is lost.
 */
const POLICY_TIMEOUT = Duration.seconds(10);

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
 * The given number of parts that may not run, each setting a variable of its own from a command.
 */
const branches = (count: number) => {
  return pipe(
    Array.range(1, count),
    Array.map((index) => {
      return `[ -f f${index} ] && X${index}=$(cat f${index})`;
    }),
    Array.join('\n'),
  );
};

/**
 * What stands before a commit in the main checkout, each of which kept the Policy from answering in time or stopped its
 * walk once.
 */
const COSTLY_LINES: readonly {
  readonly kind: string;
  readonly line: string;
}[] = [
  {
    kind: 'after scripts nested in scripts',
    line: `${NESTED_SCRIPTS}; COMMIT`,
  },
  {
    kind: 'after a thousand parts that may not run',
    line: `${branches(1000)}\nCOMMIT`,
  },
  {
    kind: 'after fifteen hundred parts that may not run',
    line: `${branches(1500)}\nCOMMIT`,
  },
  {
    kind: 'after text that doubles until it is a script of its own',
    line: `A='ls;'; ${pipe('A=$A$A; ', String.repeat(16))}sh -c "$A"; COMMIT`,
  },
  {
    kind: 'below 300 nested groups',
    line: `${pipe('{ ', String.repeat(300))}COMMIT${pipe('; }', String.repeat(300))}`,
  },
  {
    kind: 'below 320 nested groups',
    line: `${pipe('{ ', String.repeat(320))}COMMIT${pipe('; }', String.repeat(320))}`,
  },
];

/**
 * What the bundled hook answers a Bash call from a linked worktree under `main-checkout-commands` with the given value
 * of `unknown`, with how long it ran; `COMMIT` in the line stands for a commit in the main checkout.
 */
const answered = Effect.fnUntraced(function* (line: string, unknown: 'allow' | 'refuse') {
  const { main, worktree } = yield* repositoryWithWorktree(false);

  yield* writeFiles(worktree, {
    'harness.config.json': {
      policies: [
        {
          id: 'main-checkout-commands',
          options: {
            unknown,
          },
          use: 'main-checkout-commands',
        },
      ],
    },
  });

  return yield* runBundledBinTimedIn(worktree, ['hook', 'PreToolUse'], hookPayloadOf(bashIn(worktree, String.replaceAll(line, 'COMMIT', `git -C ${main} commit`))));
});

// A live clock, since the runs are timed on it.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('Bundled bin and main-checkout-commands', (it) => {
  it.effect.each(COSTLY_LINES)(
    'refuses in time a commit in the main checkout $kind',
    ({ line }) => {
      return Effect.gen(function* () {
        const byDefault = yield* answered(line, 'allow');
        const refusing = yield* answered(line, 'refuse');

        assert.strictEqual(byDefault.run.exitCode, 2, byDefault.run.stderr);
        assert.strictEqual(refusing.run.exitCode, 2, refusing.run.stderr);
        assert.isTrue(Duration.isLessThan(byDefault.ran, POLICY_TIMEOUT), `the bin ran ${Duration.format(byDefault.ran)}`);
      });
    },
    CASE_TIMEOUT,
  );
});
