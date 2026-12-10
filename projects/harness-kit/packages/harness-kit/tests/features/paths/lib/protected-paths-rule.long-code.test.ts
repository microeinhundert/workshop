import { assert, layer } from '@effect/vitest';
import { Array, ByteSize, Duration, Effect, Exit, Fiber, Option, pipe, String } from 'effect';

import type { HookPolicyList } from '#src/features/hook/model/hook-policies.ts';
import { codeMatch, codeMentions } from '#src/features/paths/model/code-mentions.ts';
import { SCAN_STEP } from '#src/features/paths/model/code-scan.ts';
import { bashIn, outcomeOf, outcomes, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A configuration of globs whose wildcards, at the ends and in the middle, a long code could make a pattern backtrack
 * on.
 */
const WILDCARDS_CONFIG = {
  policies: [
    {
      id: 'secret-writes',
      options: {
        paths: ['secrets/*.json', 'secrets/**/*.json', '**/*.pem', '**/*-*.pem', '*-*-*-*.pem', '*-*-*.pem', '**/a/**/a/**/b', 'lit[', '.env*'],
      },
      use: 'protected-paths',
    },
  ],
};

/**
 * The configuration of the README's recipe for secrets: a folder, a file and its variants.
 */
const RECIPE_CONFIG = {
  policies: [
    {
      id: 'secret-writes',
      options: {
        paths: ['secrets/**', '**/.env', '**/.env.*'],
      },
      use: 'protected-paths',
    },
  ],
};

/**
 * The size of a bundle-like script, just below the 4 MiB the guard reads as code.
 */
const BUNDLE_SIZE = ByteSize.toNumberUnsafe(ByteSize.kibibytes(3800));

/**
 * The most the guard reads as code.
 */
const MOST_CODE = ByteSize.toNumberUnsafe(ByteSize.mebibytes(4));

/**
 * The longest one decision over a long code may take. A Policy has 2 s before its timeout refuses the call; this bound
 * is the margin that tells a decision on its way to the timeout from one that is not (the tests run on a test clock,
 * which no timeout of a Policy follows). A decision takes some tens of milliseconds alone (the reading of 4 MiB is a
 * few milliseconds a glob, the rest is reading the file and the parser) and a few hundred under the load of the root
 * check's parallel suites, so 1.5 s holds with several times the room, and a reading that costs a character a few
 * microseconds (the previous one needed 1.6 to 6.5 s a glob) or backtracks overshoots it on any machine.
 */
const MOST_DECISION = Duration.millis(1500);

/**
 * The longest the test itself may run, so that the bounds above are the ones that fail first.
 */
const MOST_TEST = Duration.seconds(30);

/**
 * A line of a bundle: a read of the environment, a function and base64 text.
 */
const BUNDLE_LINE = 'var a=process.env.NODE_ENV;function f(x){return x.length>0?x.map(y=>y+1):[]}\nconst s="SGVsbG8gd29ybGQ="+"QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo=";\n';

/**
 * How a command is decided and how long it took, in milliseconds.
 */
const timedOutcome = (list: HookPolicyList, cwd: string) => {
  return Effect.fnUntraced(function* (command: string) {
    const started = performance.now();
    const outcome = yield* outcomeOf(list, bashIn(cwd, command));

    return {
      elapsed: performance.now() - started,
      outcome,
    };
  });
};

layer(SESSION_STATE_LAYER)('protected-paths over a long code an interpreter runs', (it) => {
  it.effect(
    'decides on a long code by what it names, each decision within the bound, whatever its wildcards and its characters',
    () => {
      return Effect.gen(function* () {
        const project = yield* protectedProject(WILDCARDS_CONFIG, {
          'blob.py': `x = '${pipe('Qk9yaW5nQmFzZTY0Ly8rK0FiQ2RFZkdoSWpLbE1uT3BRclN0VXZXeFl6MDEyMzQ1Njc4OQ', String.repeat(16_000))}'\n`,
          'dashes.py': `x = '${pipe('a-', String.repeat(50_000))}'\n`,
          'folders.py': `x = '${pipe('secrets/', String.repeat(125_000))}'\n`,
          'hyphens.py': `x = '${pipe('-', String.repeat(1_000_000))}.pem'\n`,
          'repeated.py': `x = '${pipe('a/', String.repeat(500_000))}b'\n`,
        });

        const list = yield* projectPolicies(project);

        const timed = yield* Effect.forEach(['python3 blob.py', 'python3 dashes.py', 'python3 folders.py', 'python3 hyphens.py', 'python3 repeated.py'], timedOutcome(list, project.root), {
          concurrency: 1,
        });

        assert.deepStrictEqual(
          Array.map(timed, ({ outcome }) => {
            return outcome;
          }),
          ['allow', 'allow', 'allow', 'refuse', 'refuse'],
        );

        Array.forEach(timed, ({ elapsed }) => {
          assert.isBelow(elapsed, Duration.toMillis(MOST_DECISION));
        });
      });
    },
    Duration.toMillis(MOST_TEST),
  );

  it.effect(
    'lets a bundle-sized script through that names no protected path, though it holds `process.env` and long runs of base64',
    () => {
      return Effect.gen(function* () {
        const unit = `${BUNDLE_LINE}const blob="${pipe('QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo', String.repeat(2000))}";\n`;
        const bundle = pipe(unit, String.repeat(Math.floor(BUNDLE_SIZE / unit.length)));

        const project = yield* protectedProject(RECIPE_CONFIG, {
          'cli.js': bundle,
        });

        const list = yield* projectPolicies(project);
        const decision = yield* timedOutcome(list, project.root)('node cli.js');

        assert.isAbove(bundle.length, BUNDLE_SIZE - unit.length);
        assert.isBelow(bundle.length, MOST_CODE);
        assert.deepStrictEqual(decision.outcome, 'allow');
        assert.isBelow(decision.elapsed, Duration.toMillis(MOST_DECISION));
      });
    },
    Duration.toMillis(MOST_TEST),
  );

  it.effect('refuses a bundle-sized script that names a protected path at its very end', () => {
    return Effect.gen(function* () {
      const bundle = `${pipe(BUNDLE_LINE, String.repeat(20_000))}require('fs').writeFileSync('app/.env.local', '')\n`;

      const project = yield* protectedProject(RECIPE_CONFIG, {
        'cli.js': bundle,
      });

      const list = yield* projectPolicies(project);
      const found = yield* outcomes(list, project.root, ['node cli.js']);

      assert.deepStrictEqual(found, ['refuse']);
    });
  });

  it.effect('finds the text a glob names wherever it stands in a code read in steps, after characters of one or two code units', () => {
    return Effect.gen(function* () {
      const mentions = codeMentions(['secrets/**', '**/.env']);
      const prefixes = [pipe('x', String.repeat(SCAN_STEP - 3)), pipe('😀', String.repeat(SCAN_STEP / 2 - 2)), pipe('é', String.repeat(SCAN_STEP + 7))];

      const codes = Array.flatMap(prefixes, (prefix) => {
        return Array.map(Array.range(0, 6), (extra) => {
          return `${prefix}${pipe(' ', String.repeat(extra))}open('secrets/t')`;
        });
      });

      const found = yield* Effect.forEach(
        codes,
        (code) => {
          return codeMatch(mentions, code);
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(
        Array.map(found, (match, index) => {
          return Option.map(match, ({ span }) => {
            return pipe(codes[index] ?? '', String.slice(span.start, span.end));
          });
        }),
        Array.replicate(Option.some('secrets/'), codes.length),
      );
    });
  });

  it.effect('lets an interruption stop the reading of a long code between steps, which a synchronous reading would finish first', () => {
    return Effect.gen(function* () {
      const mentions = codeMentions(['*-*-*-*.pem']);
      const code = `${pipe('-', String.repeat(MOST_CODE - 5))}.pem`;
      const fiber = yield* Effect.forkChild(codeMatch(mentions, code));

      yield* Effect.yieldNow;
      yield* Fiber.interrupt(fiber);

      const exit = yield* Fiber.await(fiber);

      assert.isTrue(Exit.hasInterrupts(exit));
    });
  });
});
