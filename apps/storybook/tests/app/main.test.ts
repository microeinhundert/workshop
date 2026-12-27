import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { defineHostMain, defineMain } from '#src/app/main.ts';
import { FIXTURE_REPOSITORY } from '#tests/helpers/fixture-storybook.ts';

/**
 * The settings that send nothing: no telemetry, no crash reports, no news, and no file that tells of this machine.
 */
const SILENT = {
  disableProjectJson: true,
  disableTelemetry: true,
  disableWhatsNewNotifications: true,
  enableCrashReports: false,
};

describe('The settings of a Storybook', () => {
  it('send nothing in a contributor’s, and hold its own stories', () => {
    const { core, stories } = defineMain('/repository/packages/plain/.storybook');

    assert.deepStrictEqual(core, SILENT);
    assert.deepStrictEqual(stories, [
      {
        directory: '../.storybook/pages',
        files: '**/*.stories.tsx',
        titlePrefix: 'Plain',
      },
      {
        directory: '../src',
        files: '**/*.stories.tsx',
        titlePrefix: 'Plain',
      },
    ]);
  });

  it.effect('send nothing in the one of all, and hold the stories of every contributor, but not its own', () => {
    return Effect.gen(function* () {
      const { core, stories } = yield* Effect.promise(() => {
        return defineHostMain(FIXTURE_REPOSITORY, `${FIXTURE_REPOSITORY}/packages/plain/.storybook`);
      });

      assert.deepStrictEqual(core, SILENT);
      assert.deepStrictEqual(stories, [
        {
          directory: '../../../projects/fixture/apps/clipped/.storybook/pages',
          files: '**/*.stories.tsx',
          titlePrefix: 'Fixture/Clipped',
        },
        {
          directory: '../../../projects/fixture/apps/clipped/src',
          files: '**/*.stories.tsx',
          titlePrefix: 'Fixture/Clipped',
        },
      ]);
    });
  });
});
