import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, pipe, Schema, String, Struct } from 'effect';

import { MusicId, TrackId } from '#src/shared/model/track-ids.ts';
import { answered, bodiesOf } from '#tests/helpers/scripted-remote-control.ts';
import { accepted, againstRemote } from '#tests/helpers/scripted-stage.ts';
import { readJson, sessionQuotes, stageCallOf } from '#tests/helpers/session-quotes.ts';

/**
 * The Track the tests load.
 */
const TRACK = TrackId.make('ef7f372ade801a86f09a4dcf653ed8930113656e3d4a64cb0f6682c3eb9cd830');

/**
 * The music of that Track.
 */
const MUSIC = MusicId.make('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef');

/**
 * Reads the Track of a stage that answers with one as Remote Control writes it.
 */
const trackReadFrom = Effect.fnUntraced(function* (track: Schema.JsonObject) {
  const { firstState } = yield* sessionQuotes;

  const { result } = yield* againstRemote(
    (stageRemote) => {
      return stageRemote.state;
    },
    () => {
      return answered(200, {
        ReturnValue: Struct.assign(firstState.ReturnValue, {
          LengthSeconds: 215.5,
          Track: track,
        }),
      });
    },
  );

  return result;
});

describe('Stage remote Track', () => {
  it.effect('loads a Track by the ID of its sound and that of its music', () => {
    return Effect.gen(function* () {
      const { requests } = yield* againstRemote((stageRemote) => {
        return stageRemote.loadTrack({
          music: MUSIC,
          track: TRACK,
        });
      }, accepted);

      const expected = yield* readJson('{"Command": {"Track": "ef7f372ade801a86f09a4dcf653ed8930113656e3d4a64cb0f6682c3eb9cd830", "Music": {"Music": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"}}}');

      assert.deepStrictEqual(bodiesOf(requests), [stageCallOf('LoadTrack', expected)]);
    });
  });

  it.effect('loads a Track whose music nobody knows with no field for it', () => {
    return Effect.gen(function* () {
      const { requests } = yield* againstRemote((stageRemote) => {
        return stageRemote.loadTrack({
          track: TRACK,
        });
      }, accepted);

      const expected = yield* readJson('{"Command": {"Track": "ef7f372ade801a86f09a4dcf653ed8930113656e3d4a64cb0f6682c3eb9cd830"}}');

      assert.deepStrictEqual(bodiesOf(requests), [stageCallOf('LoadTrack', expected)]);
    });
  });

  it.effect('unloads the Track with a command that carries nothing', () => {
    return Effect.gen(function* () {
      const { requests } = yield* againstRemote((stageRemote) => {
        return stageRemote.unloadTrack;
      }, accepted);

      const expected = yield* readJson('{"Command": {}}');

      assert.deepStrictEqual(bodiesOf(requests), [stageCallOf('UnloadTrack', expected)]);
    });
  });

  it.effect('reads the loaded Track with its length and its music, and leaves out what there is nothing to say of', () => {
    return Effect.gen(function* () {
      const { lengthSeconds, track } = yield* trackReadFrom({
        Failed: '',
        Failure: '',
        Fetching: '',
        Loaded: TRACK,
        Music: MUSIC,
      });

      assert.strictEqual(lengthSeconds, 215.5);
      assert.deepStrictEqual(track, {
        loaded: TRACK,
        music: MUSIC,
      });
    });
  });

  it.effect('reads which Track could not be loaded and why, beside the one that plays on', () => {
    return Effect.gen(function* () {
      const { track } = yield* trackReadFrom({
        Failed: MUSIC,
        Failure: 'the file is no WAV file',
        Fetching: '',
        Loaded: TRACK,
        Music: '',
      });

      assert.deepStrictEqual(track, {
        failed: TrackId.make(MUSIC),
        failure: 'the file is no WAV file',
        loaded: TRACK,
      });
    });
  });

  it('takes an ID of 64 small hexadecimal digits, and nothing that is shorter, longer, in capitals or a path', () => {
    const isId = Schema.is(TrackId);
    const short = pipe(TRACK, String.slice(1));

    assert.isTrue(isId(TRACK));
    assert.deepStrictEqual(Array.filter(['', short, `${TRACK}0`, String.toUpperCase(TRACK), `${short}g`, '../sound.wav'], isId), []);
  });
});
