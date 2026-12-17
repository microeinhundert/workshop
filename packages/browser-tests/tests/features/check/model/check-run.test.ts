import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { type CheckRequest, checkRun, decodeCheckRun, encodeCheckRun } from '#src/features/check/model/check-run.ts';

/**
 * A request of `check` for a URL that names nothing else.
 */
const BARE: CheckRequest = {
  baselines: Option.none(),
  headers: Option.none(),
  ignoredProblems: [],
  output: Option.none(),
  pages: [],
  readyUrl: Option.none(),
  shouldCheckAccessibility: true,
  start: Option.none(),
  url: 'http://localhost:8787',
  viewports: [],
};

/**
 * Makes a path of the command line absolute below `/work`, as `check` does with its working directory.
 */
const resolve = (path: string) => {
  return `/work/${path}`;
};

describe('checkRun', () => {
  it('checks the root page of a bare request with the defaults, writing the results into the working directory', () => {
    assert.deepStrictEqual(checkRun(BARE, '/work', resolve), {
      options: {
        ignoredProblems: [],
        output: '/work/browser-tests-results',
        url: 'http://localhost:8787',
      },
      pages: ['/'],
    });
  });

  it('carries everything a request names, with its paths made absolute and its start command run in the working directory', () => {
    const run = checkRun(
      {
        baselines: Option.some('baselines'),
        headers: Option.some({
          authorization: 'Bearer token',
        }),
        ignoredProblems: ['favicon.ico'],
        output: Option.some('results'),
        pages: ['/', '/pricing'],
        readyUrl: Option.some('http://localhost:8787/health'),
        shouldCheckAccessibility: false,
        start: Option.some('npx wrangler dev'),
        url: 'http://localhost:8787',
        viewports: [390],
      },
      '/work',
      resolve,
    );

    assert.deepStrictEqual(run, {
      options: {
        accessibility: false,
        headers: {
          authorization: 'Bearer token',
        },
        ignoredProblems: ['favicon.ico'],
        output: '/work/results',
        screenshots: {
          baselines: '/work/baselines',
        },
        start: {
          command: 'npx wrangler dev',
          cwd: '/work',
          readyUrl: 'http://localhost:8787/health',
        },
        url: 'http://localhost:8787',
        viewports: [390],
      },
      pages: ['/', '/pricing'],
    });
  });

  it('waits for the tested URL where the request starts a server and names no ready URL', () => {
    const run = checkRun(
      {
        ...BARE,
        start: Option.some('npm run dev'),
      },
      '/work',
      resolve,
    );

    assert.deepStrictEqual(run.options.start, {
      command: 'npm run dev',
      cwd: '/work',
    });
  });

  it.effect('reads back the run it carries to Playwright as JSON', () => {
    return Effect.gen(function* () {
      const run = checkRun(
        {
          ...BARE,
          pages: ['/about'],
          start: Option.some('npm run dev'),
        },
        '/work',
        resolve,
      );

      const json = yield* encodeCheckRun(run);

      const decoded = yield* decodeCheckRun(json);

      assert.deepStrictEqual(decoded, run);
    });
  });

  it.effect('refuses a run without a page', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(decodeCheckRun('{"options":{"url":"http://localhost"},"pages":[]}'));

      assert.include(failure.message, 'pages');
    });
  });
});
