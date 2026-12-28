import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Effect } from 'effect';

import { begunRun, type OtherWords, ranAfterQuit, SCRIPT_TIMEOUT, UNCHANGED } from '#tests/helpers/hand-over-runs.ts';
import { buildsOf, openedBuilds, recordsOf } from '#tests/helpers/stand-in-apps.ts';

layer(NodeServices.layer, {
  excludeTestServices: true,
})('the words the script of a hand-over is told', (it) => {
  it.effect.each<{
    readonly others: OtherWords;
    readonly what: string;
  }>([
    {
      others: {
        pid: '',
      },
      what: 'which process to wait for',
    },
    {
      others: {
        pid: '-1',
      },
      what: 'a process that is every one',
    },
    {
      others: {
        bundle: '',
      },
      what: 'where the app is',
    },
    {
      others: {
        staged: '',
      },
      what: 'where the new one is',
    },
    {
      others: {
        aside: '',
      },
      what: 'where the old one waits',
    },
    {
      others: {
        record: '',
      },
      what: 'where the record is',
    },
    {
      others: {
        opener: '',
      },
      what: 'what opens an app',
    },
    {
      others: {
        bundle: 'Editor.app',
      },
      what: 'a path that depends on where it runs',
    },
    {
      others: {
        aside: '/',
      },
      what: 'a folder that is no app',
    },
    {
      others: {
        confirming: '',
      },
      what: 'how long to wait for the new one',
    },
    {
      others: {
        quitting: 'long',
      },
      what: 'a time that is no number',
    },
  ])(
    'refuses to begin where it is not told rightly: $what',
    ({ others }) => {
      return Effect.gen(function* () {
        const begun = yield* begunRun('confirms');
        const exitCode = yield* ranAfterQuit(begun, others);
        const builds = yield* buildsOf(begun.places);
        const opened = yield* openedBuilds(begun.places);
        const records = yield* recordsOf(begun.places);

        assert.strictEqual(exitCode, 64);
        deepStrictEqual(builds, UNCHANGED);
        deepStrictEqual(opened, []);
        deepStrictEqual(records, ['awaited.json']);
      });
    },
    SCRIPT_TIMEOUT,
  );
});
