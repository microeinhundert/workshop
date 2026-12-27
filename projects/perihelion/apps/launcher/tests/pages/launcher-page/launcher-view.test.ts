import { assert, describe, it } from '@effect/vitest';
import { Function } from 'effect';

import { InstallState } from '#src/features/install/model/install-state.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { DOWNLOADING, failedWithoutSource, installing, LOST, READY, running, showing, shown, UNPACKING, UNTOUCHED } from '#tests/helpers/viewed-launcher.ts';

describe('the view of an answered Launcher', () => {
  it.each([
    {
      key: 'checking',
      kind: 'poster',
      snapshot: Function.constant(installing(InstallState.cases.Checking.make({}))),
    },
    {
      key: 'downloading',
      kind: 'poster',
      snapshot: Function.constant(DOWNLOADING),
    },
    {
      key: 'unpacking',
      kind: 'poster',
      snapshot: Function.constant(UNPACKING),
    },
    {
      key: 'ready',
      kind: 'poster',
      snapshot: Function.constant(READY),
    },
    {
      key: 'starting',
      kind: 'poster',
      snapshot: Function.constant(running(StageRun.cases.Starting.make({}))),
    },
    {
      key: 'running',
      kind: 'poster',
      snapshot: Function.constant(showing(true)),
    },
    {
      key: 'lost',
      kind: 'poster',
      snapshot: Function.constant(LOST),
    },
    {
      key: 'flash-warning',
      kind: 'page',
      snapshot: Function.constant(showing(false)),
    },
    {
      key: 'port-taken',
      kind: 'page',
      snapshot: Function.constant(running(StageRun.cases.PortTaken.make({}))),
    },
    {
      key: 'version-mismatch',
      kind: 'page',
      snapshot: Function.constant(running(StageRun.cases.VersionMismatch.make({}))),
    },
    {
      key: 'source-unknown',
      kind: 'page',
      snapshot: failedWithoutSource,
    },
  ])('shows $key as a $kind', ({ key, kind, snapshot }) => {
    assert.deepStrictEqual(
      shown({
        ...snapshot(),
        reports: 'declined',
      }),
      [kind, key],
    );
  });

  it('is a poster while the Stage closes', () => {
    assert.deepStrictEqual(
      shown(showing(false), {
        ...UNTOUCHED,
        isStopAsked: true,
      }),
      ['poster', 'closing'],
    );
  });
});
