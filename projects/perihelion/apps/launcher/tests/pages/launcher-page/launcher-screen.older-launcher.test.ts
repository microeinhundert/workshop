import { assert, describe, it } from '@effect/vitest';
import { AppUpdateState, InstallState, VersionMissing } from '@microeinhundert/updates';
import { Array } from 'effect';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import type { PageScreen, StageKey, StageScreen } from '#src/pages/launcher-page/screen-parts.ts';
import { LAUNCHER_ARRIVING, LAUNCHER_CHECKING, LAUNCHER_OFF, LAUNCHER_READY, LAUNCHER_SET_ASIDE } from '#tests/helpers/launcher-notices.ts';
import { commandsOf, screenWhere, wordsOf } from '#tests/helpers/seen-screens.ts';
import { LAUNCHER_MOVABLE, launcherStuck } from '#tests/helpers/stuck-launchers.ts';

/**
 * The page of a screen that has to be read.
 */
const pageOf = (screen: StageScreen): PageScreen<StageKey> => {
  if (screen.kind !== 'page') {
    return assert.fail(`"${screen.title}" is a poster`);
  }

  return screen;
};

/**
 * The page of a Stage that comes from another version than this Launcher.
 */
const mismatchPage = (launcherUpdate: AppUpdateState) => {
  return pageOf(
    screenWhere({
      launcherUpdate,
      run: StageRun.cases.VersionMismatch.make({}),
    }),
  );
};

/**
 * The page of a Launcher for which there is no Stage.
 */
const missingPage = (launcherUpdate: AppUpdateState) => {
  return pageOf(
    screenWhere({
      install: InstallState.cases.Failed.make({
        failure: VersionMissing.make({}),
      }),
      launcherUpdate,
    }),
  );
};

describe('launcherScreen where only a newer Launcher helps', () => {
  it.each<{
    readonly launcherUpdate: AppUpdateState;
    readonly said: readonly string[];
  }>([
    {
      launcherUpdate: LAUNCHER_CHECKING,
      said: ['The Launcher is looking for a newer one.'],
    },
    {
      launcherUpdate: AppUpdateState.cases.Idle.make({}),
      said: ['A newer Launcher arrives by itself.'],
    },
    {
      launcherUpdate: LAUNCHER_ARRIVING,
      said: ['Launcher 0.2.0 is on its way.', '60.0 MB of 120.0 MB'],
    },
    {
      launcherUpdate: LAUNCHER_READY,
      said: ['Launcher 0.2.0 is ready.', 'It opens the next time you start the Launcher.'],
    },
    {
      launcherUpdate: LAUNCHER_SET_ASIDE,
      said: ['Launcher 0.2.0 didn’t work, so it was set aside.', 'Launcher 0.1.0 is in use until a newer one arrives.'],
    },
    {
      launcherUpdate: launcherStuck('translocated'),
      said: ['macOS runs Perihelion from a temporary place.', 'Move it to the Applications folder, and open it there.'],
    },
    {
      launcherUpdate: LAUNCHER_MOVABLE,
      said: ['macOS runs Perihelion from a temporary place.', 'A copy in the Applications folder can update itself.'],
    },
    {
      launcherUpdate: LAUNCHER_OFF,
      said: ['This build does not update itself.', 'Ask whoever gave it to you for a newer one.'],
    },
  ])('says first how far that one is, over the buttons: $launcherUpdate._tag', ({ launcherUpdate, said }) => {
    assert.deepStrictEqual(mismatchPage(launcherUpdate).facts[0], said);
    assert.deepStrictEqual(missingPage(launcherUpdate).facts[0], said);
  });

  it.each([
    {
      actions: [
        ['start', 'other'],
        ['restart', 'main'],
      ],
      launcherUpdate: LAUNCHER_READY,
      page: mismatchPage,
      what: 'the restart beside another start of the Stage, which keeps its place, once a newer one is ready',
    },
    {
      actions: [
        ['start', 'other'],
        ['move', 'main'],
      ],
      launcherUpdate: LAUNCHER_MOVABLE,
      page: mismatchPage,
      what: 'the move beside another start of the Stage, where none can come without it',
    },
    {
      actions: [['start', 'other']],
      launcherUpdate: LAUNCHER_ARRIVING,
      page: mismatchPage,
      what: 'another start of the Stage while it is not',
    },
    {
      actions: [
        ['retry', 'other'],
        ['restart', 'main'],
      ],
      launcherUpdate: LAUNCHER_READY,
      page: missingPage,
      what: 'the restart beside another look for a Stage, which keeps its place, once a newer one is ready',
    },
    {
      actions: [['retry', 'main']],
      launcherUpdate: LAUNCHER_ARRIVING,
      page: missingPage,
      what: 'another look for a Stage while it is not',
    },
  ])('offers $what', ({ actions, launcherUpdate, page }) => {
    const offered = Array.map(page(launcherUpdate).actions, ({ command, rank }) => {
      return [command, rank];
    });

    assert.deepStrictEqual(offered, actions);
  });

  it('sends nobody away for a Launcher that arrives by itself', () => {
    const words = `${wordsOf(mismatchPage(LAUNCHER_READY))} ${wordsOf(missingPage(LAUNCHER_READY))}`;

    assert.notInclude(words, 'Get the newest Launcher');
  });

  it('changes nothing of a screen that a newer Launcher does not help with', () => {
    const run = StageRun.cases.PortTaken.make({});

    const beside = screenWhere({
      launcherUpdate: LAUNCHER_READY,
      run,
    });

    assert.deepStrictEqual(commandsOf(beside), ['start']);
  });
});
