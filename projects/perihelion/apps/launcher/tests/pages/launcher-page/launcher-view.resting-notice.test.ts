import { describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { InstallState, UpdateState } from '@microeinhundert/updates';
import { Array, Function, Option, Struct } from 'effect';

import type { LauncherNotice } from '#src/pages/launcher-page/launcher-notice.ts';
import { LAUNCHER_CHECKING, LAUNCHER_OFF, STAGE_OFF } from '#tests/helpers/launcher-notices.ts';
import { DOWNLOADING, failedOnDisk, failedWithoutSource, installing, noticeOf, READY, UNPACKING } from '#tests/helpers/viewed-launcher.ts';

/**
 * Every line the notice has beside it, but for the versions.
 */
const detailsOf = ({ parts }: LauncherNotice) => {
  return Array.flatMap(parts, Struct.get('details'));
};

describe('the notice of the header, while nothing newer is known of', () => {
  it.each([
    {
      snapshot: Function.constant(installing(InstallState.cases.Checking.make({}))),
      what: 'looked for',
    },
    {
      snapshot: Function.constant(DOWNLOADING),
      what: 'downloaded',
    },
    {
      snapshot: Function.constant(UNPACKING),
      what: 'unpacked',
    },
    {
      snapshot: failedOnDisk,
      what: 'missing after a failure',
    },
  ])('says the version of the Launcher alone while a first Stage is $what', ({ snapshot }) => {
    deepStrictEqual(noticeOf(snapshot()), {
      label: 'Launcher',
      news: ['', ''],
      parts: [
        {
          action: Option.none(),
          details: ['A newer Launcher arrives by itself.'],
          key: 'launcher',
        },
      ],
      phase: 'launcher',
      value: {
        kind: 'word',
        light: 'none',
        text: '0.1.0',
      },
      versions: ['Launcher 0.1.0'],
    });
  });

  it('says of a build that knows no place to download from that it does not update itself', () => {
    const notice = noticeOf({
      ...failedWithoutSource(),
      launcherUpdate: LAUNCHER_OFF,
      update: STAGE_OFF,
    });

    deepStrictEqual(detailsOf(notice), ['This build does not update itself.']);
    deepStrictEqual(notice.versions, ['Launcher 0.1.0']);
  });

  it('says while a first Stage is missing that a newer Launcher is looked for', () => {
    const notice = noticeOf({
      ...DOWNLOADING,
      launcherUpdate: LAUNCHER_CHECKING,
    });

    deepStrictEqual(detailsOf(notice), ['The Launcher is looking for a newer one.']);
    deepStrictEqual(notice.value, {
      kind: 'word',
      light: 'passing',
      text: '0.1.0',
    });
  });

  it.each([
    {
      launcherUpdate: LAUNCHER_OFF,
      sentence: 'This build updates neither the Stage nor itself.',
      update: STAGE_OFF,
      what: 'of a build that knows no place for either',
    },
    {
      launcherUpdate: LAUNCHER_OFF,
      sentence: 'A newer Stage arrives by itself.',
      update: UpdateState.cases.Idle.make({}),
      what: 'of a build that knows a place for the Stage alone',
    },
    {
      launcherUpdate: LAUNCHER_CHECKING,
      sentence: 'The Launcher is looking for newer versions.',
      update: UpdateState.cases.Idle.make({}),
      what: 'while a newer Launcher alone is looked for',
    },
  ])('says beside an installed Stage what arrives $what', ({ launcherUpdate, sentence, update }) => {
    const notice = noticeOf({
      ...READY,
      launcherUpdate,
      update,
    });

    deepStrictEqual(detailsOf(notice), [sentence]);
  });
});
