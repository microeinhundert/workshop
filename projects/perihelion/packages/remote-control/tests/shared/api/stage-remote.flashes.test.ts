import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import type { FlashesCommand } from '#src/shared/model/flashes-command.ts';
import { answered, bodiesOf } from '#tests/helpers/scripted-remote-control.ts';
import { accepted, againstRemote } from '#tests/helpers/scripted-stage.ts';
import { readJson, stageCallOf } from '#tests/helpers/session-quotes.ts';

/**
 * The body of the one request a command for the Flashes sends.
 */
const bodyOf = Effect.fnUntraced(function* (command: FlashesCommand) {
  const { requests } = yield* againstRemote((stageRemote) => {
    return stageRemote.setFlashes(command);
  }, accepted);

  return bodiesOf(requests);
});

describe('Stage remote flash commands', () => {
  it.effect('softens the flashes without a word on the warning, which so stays as it is', () => {
    return Effect.gen(function* () {
      const bodies = yield* bodyOf({
        areSoftened: true,
      });

      const expected = yield* readJson('{"Command": {"bAreSoftened": {"bAreSoftened": true}}}');

      assert.deepStrictEqual(bodies, [stageCallOf('SetFlashes', expected)]);
    });
  });

  it.effect('answers for the viewer in one command, a no written as a value and not left out', () => {
    return Effect.gen(function* () {
      const bodies = yield* bodyOf({
        areSoftened: false,
        isWarningGiven: true,
      });

      const expected = yield* readJson('{"Command": {"bAreSoftened": {"bAreSoftened": false}, "bIsWarningGiven": {"bIsWarningGiven": true}}}');

      assert.deepStrictEqual(bodies, [stageCallOf('SetFlashes', expected)]);
    });
  });

  it.effect('reads from the state a viewer who chose softened flashes and has yet to be warned', () => {
    return Effect.gen(function* () {
      const awaiting = yield* readJson(
        '{"ReturnValue": {"Phase": "Show", "OpeningSecondsLeft": 0, "Seconds": 2.8, "LengthSeconds": 90, "ShowSeconds": 2.8, "ShowLengthSeconds": 90, "Show": {"Tracks": [], "TrackIndex": {}, "NextIndex": {}, "bIsNextReady": false, "JumpingToIndex": {}, "bIsLoading": false, "Failure": ""},"Track": {"Loaded": "", "Music": "", "Score": "", "Fetching": "", "FetchingScore": "", "Failed": "", "FailedScore": "", "Failure": ""}, "bIsPlaying": false, "Rate": 1, "Tempo": 128, "Beat": 5.97, "Act": 0, "View": "Floor", "Yaw": 0, "Pitch": 0, "Zoom": 1, "ControlSource": "Playback", "ShowSource": "Playback", "FixturesSource": "Playback", "TrussesSource": "Playback", "LasersSource": "Playback", "StrobesSource": "Playback", "PixelLinesSource": "Playback", "ScreensSource": "Playback", "ColorPresets": [], "ScreenDrawings": [], "ScreenPresets": [], "Screens": [], "bAreScreensHeldBack": false, "MostFlashesASecond": 3, "MostFlashesInFiveSeconds": 11, "FlashesHeldBack": 0, "FlashForecast": "NoneHeldBack", "bIsLookingOverScore": false, "FlashesLeftOut": 0, "bAreFlashesSoftened": true, "bIsFlashWarningGiven": false, "HeadsWithoutImage": 0}}',
      );

      const { result } = yield* againstRemote(
        (stageRemote) => {
          return stageRemote.state;
        },
        () => {
          return answered(200, awaiting);
        },
      );

      assert.deepStrictEqual([result.areFlashesSoftened, result.isFlashWarningGiven], [true, false]);
    });
  });
});
