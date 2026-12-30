import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Array, Effect, Record } from 'effect';

import { SUITES_APART_CONSTRUCTOR } from '#src/features/workspace/lib/suites-apart-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

/**
 * What the Check reports, by subject, on a repository of one package with the given scripts and test files.
 */
const reportedOn = Effect.fnUntraced(function* (scripts: { readonly [script in string]: string }, suites: readonly string[]) {
  const root = yield* temporaryRepository({
    'package.json': {
      name: 'root',
      workspaces: ['packages/*'],
    },
    'packages/kit/package.json': {
      name: '@demo/kit',
      scripts,
    },
    ...Record.fromIterableWith(suites, (suite) => {
      return [`packages/kit/tests/${suite}`, ''];
    }),
  });

  const check = yield* builtCheck(SUITES_APART_CONSTRUCTOR);
  const run = yield* runCheck(check, root);

  return Array.map(run.newViolations, ({ message, subject }) => {
    return {
      message,
      subject,
    };
  });
});

layer(NodeServices.layer)('Suites apart', (it) => {
  it.effect('passes the usual run, the coverage run and a run apart in the one form', () => {
    return Effect.gen(function* () {
      const reported = yield* reportedOn(
        {
          test: 'vp test',
          'test:coverage': 'HOUSE_COVERAGE=true vp test',
          'test:model-checks': 'vp test run --config model-checks.config.ts',
        },
        ['lock.model-checks.test.ts', 'lock.test.ts'],
      );

      assert.deepStrictEqual(reported, []);
    });
  });

  it.effect('reports a run apart that is switched in another way', () => {
    return Effect.gen(function* () {
      const reported = yield* reportedOn(
        {
          'test:live': 'KIT_LIVE=1 vp test',
        },
        ['npm.live.test.ts'],
      );

      assert.deepStrictEqual(reported, [
        {
          message: 'The `test:live` script of packages/kit/package.json is `KIT_LIVE=1 vp test`, which is not how suites that run apart are started.',
          subject: 'packages/kit: test:live',
        },
      ]);
    });
  });

  it.effect('reports a run apart of a name that is not listed', () => {
    return Effect.gen(function* () {
      const reported = yield* reportedOn(
        {
          'test:slow': 'vp test run --config slow.config.ts',
        },
        [],
      );

      assert.deepStrictEqual(reported, [
        {
          message: 'The `test:slow` script of packages/kit/package.json is `vp test run --config slow.config.ts`, which is not how suites that run apart are started.',
          subject: 'packages/kit: test:slow',
        },
      ]);
    });
  });

  it.effect('reports suites that the usual run leaves out and no script runs', () => {
    return Effect.gen(function* () {
      const reported = yield* reportedOn(
        {
          test: 'vp test',
        },
        ['npm.live.test.ts'],
      );

      assert.deepStrictEqual(reported, [
        {
          message: 'packages/kit holds `*.live.test.ts` files, which `npm test` leaves out, and has no `test:live` script that runs them.',
          subject: 'packages/kit: test:live',
        },
      ]);
    });
  });
});
