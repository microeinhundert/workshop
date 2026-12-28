import { describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import type { ApplicationsPlace, PlaceFault } from '@microeinhundert/updates';
import { Array, Option, Struct } from 'effect';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { MOVE } from '#tests/helpers/launcher-notices.ts';
import { LAUNCHER_MOVABLE, LAUNCHER_MOVING, launcherStuck } from '#tests/helpers/stuck-launchers.ts';
import { noticeOfLauncher, running, showing } from '#tests/helpers/viewed-launcher.ts';

describe('the notice of the header, for a Launcher that cannot be replaced where it is', () => {
  it.each<{
    readonly details: readonly string[];
    readonly fault: PlaceFault;
  }>([
    {
      details: ['macOS runs Perihelion from a temporary place.', 'Move it to the Applications folder, and open it there.'],
      fault: 'translocated',
    },
    {
      details: ['Perihelion is on a disk that can’t be written to.', 'Move it to the Applications folder, and open it there.'],
      fault: 'read-only',
    },
    {
      details: ['This account may not change Perihelion.', 'Open it once from the account that put it there.'],
      fault: 'unwritable',
    },
    {
      details: ['Perihelion is on another disk than your home folder.', 'Move it to the disk of your home folder, and open it there.'],
      fault: 'other-volume',
    },
  ])('says why it cannot come and what to do about it: $fault', ({ details, fault }) => {
    const notice = noticeOfLauncher(launcherStuck(fault));

    deepStrictEqual(Struct.pick(notice, ['label', 'news', 'parts', 'phase', 'value']), {
      label: 'Launcher',
      news: ['The Launcher can’t update itself where it is.', ''],
      parts: [
        {
          action: Option.none(),
          details,
          key: 'launcher-not-possible',
        },
      ],
      phase: 'launcher-not-possible',
      value: {
        kind: 'word',
        light: 'none',
        text: 'can’t update',
      },
    });
  });

  it.each<{
    readonly details: readonly string[];
    readonly fault: PlaceFault;
    readonly to: ApplicationsPlace;
  }>([
    {
      details: ['macOS runs Perihelion from a temporary place.', 'A copy in the Applications folder can update itself.'],
      fault: 'translocated',
      to: 'shared',
    },
    {
      details: ['Perihelion is on a disk that can’t be written to.', 'A copy in the Applications folder can update itself.'],
      fault: 'read-only',
      to: 'shared',
    },
    {
      details: ['This account may not change Perihelion.', 'A copy in your own Applications folder can update itself.'],
      fault: 'unwritable',
      to: 'home',
    },
    {
      details: ['Perihelion is on another disk than your home folder.', 'A copy in your own Applications folder can update itself.'],
      fault: 'other-volume',
      to: 'home',
    },
  ])('says why it cannot come, and offers to move the Launcher to where it can: $fault to $to', ({ details, fault, to }) => {
    const notice = noticeOfLauncher(launcherStuck(fault, to));

    deepStrictEqual(Struct.pick(notice, ['label', 'news', 'parts', 'phase', 'value']), {
      label: 'Launcher',
      news: ['The Launcher can’t update itself where it is, but it can move.', ''],
      parts: [
        {
          action: Option.some(MOVE),
          details,
          key: 'launcher-movable',
        },
      ],
      phase: 'launcher-movable',
      value: {
        kind: 'word',
        light: 'none',
        text: 'can’t update',
      },
    });
  });

  it('says that the Launcher moves, and keeps its button and the words over it in their place', () => {
    const notice = noticeOfLauncher(LAUNCHER_MOVING);

    deepStrictEqual(Struct.pick(notice, ['label', 'news', 'parts', 'phase', 'value']), {
      label: 'Launcher',
      news: ['The Launcher is moving to Applications. It opens again by itself.', ''],
      parts: noticeOfLauncher(LAUNCHER_MOVABLE).parts,
      phase: 'launcher-moving',
      value: {
        kind: 'word',
        light: 'passing',
        text: 'moving',
      },
    });
  });

  it.each([
    {
      snapshot: running(StageRun.cases.Starting.make({})),
      what: 'starts',
    },
    {
      snapshot: showing(true),
      what: 'runs',
    },
  ])('says that the move closes a Stage that $what', ({ snapshot }) => {
    const { parts } = noticeOfLauncher(LAUNCHER_MOVABLE, snapshot);

    deepStrictEqual(Array.flatMap(parts, Struct.get('details')), ['macOS runs Perihelion from a temporary place.', 'A copy in the Applications folder can update itself.', 'Moving closes the Stage.']);
  });
});
