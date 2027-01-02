import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { readJson, sessionQuotes, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Effect } from 'effect';

import { againstStage } from '#tests/helpers/remote-stage.ts';

/**
 * What a stage answers to `GetState` whose viewer chose softened flashes and has yet to be warned.
 */
const AWAITING =
  '{"ReturnValue": {"Phase": "Show", "OpeningSecondsLeft": 0, "Seconds": 2.8, "LengthSeconds": 90, "ShowSeconds": 2.8, "ShowLengthSeconds": 90, "Show": {"Tracks": [], "TrackIndex": {}, "NextIndex": {}, "bIsNextReady": false, "JumpingToIndex": {}, "bIsLoading": false, "Failure": ""},"Track": {"Loaded": "", "Music": "", "Score": "", "Fetching": "", "FetchingScore": "", "Failed": "", "FailedScore": "", "Failure": ""}, "bIsPlaying": false, "Rate": 1, "Tempo": 128, "Beat": 5.97, "Act": 0, "View": "Floor", "Yaw": 0, "Pitch": 0, "Zoom": 1, "ControlSource": "Playback", "ShowSource": "Playback", "FixturesSource": "Playback", "TrussesSource": "Playback", "LasersSource": "Playback", "StrobesSource": "Playback", "PixelLinesSource": "Playback", "ScreensSource": "Playback", "ColorPresets": [], "ScreenPresets": [], "ScreenDrawings": [], "Screens": [], "bAreScreensHeldBack": false, "MostFlashesASecond": 3, "MostFlashesInFiveSeconds": 11, "FlashesHeldBack": 0, "FlashForecast": "NoneHeldBack","bIsLookingOverScore": false,"FlashesLeftOut": 0,"bAreFlashesSoftened": true, "bIsFlashWarningGiven": false, "HeadsWithoutImage": 0}}';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Set flashes command', (it) => {
  it.effect('set-flashes softens the flashes and answers the warning as the documented session did, and prints how the stage has both then', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const { bodies, printed } = yield* againstStage(['set-flashes', '--soften', '--warned'], 200, session.firstState);

      assert.deepStrictEqual(bodies, [stageCallOf('SetFlashes', session.setFlashes), stageCallOf('GetState', {})]);
      assert.deepStrictEqual(printed, ['softened flashes: off', 'flash warning: given']);
    });
  });

  it.effect('set-flashes lets the flashes flash with --no-soften and warns the next viewer with --no-warned', () => {
    return Effect.gen(function* () {
      const answer = yield* readJson(AWAITING);
      const { bodies, printed } = yield* againstStage(['set-flashes', '--no-soften', '--no-warned'], 200, answer);
      const expected = yield* readJson('{"Command": {"bAreSoftened": {"bAreSoftened": false}, "bIsWarningGiven": {"bIsWarningGiven": false}}}');

      assert.deepStrictEqual(bodies[0], stageCallOf('SetFlashes', expected));
      assert.deepStrictEqual(printed, ['softened flashes: on', 'flash warning: awaited']);
    });
  });

  it.effect('set-flashes leaves out what no flag names, so the stage keeps it', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const { bodies } = yield* againstStage(['set-flashes', '--soften'], 200, session.firstState);
      const expected = yield* readJson('{"Command": {"bAreSoftened": {"bAreSoftened": true}}}');

      assert.deepStrictEqual(bodies[0], stageCallOf('SetFlashes', expected));
    });
  });
});
