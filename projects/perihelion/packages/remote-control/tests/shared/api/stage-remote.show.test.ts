import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Predicate, Struct } from 'effect';

import { ShowSeconds, TrackIndex } from '#src/shared/model/show-measures.ts';
import { MusicId, ScoreId, TrackId } from '#src/shared/model/track-ids.ts';
import { answered, bodiesOf } from '#tests/helpers/scripted-remote-control.ts';
import { accepted, againstRemote } from '#tests/helpers/scripted-stage.ts';
import { readJson, sessionQuotes, stageCallOf } from '#tests/helpers/session-quotes.ts';

/**
 * The Track the Shows start with.
 */
const TRACK = TrackId.make('ef7f372ade801a86f09a4dcf653ed8930113656e3d4a64cb0f6682c3eb9cd830');

/**
 * The music of that Track.
 */
const MUSIC = MusicId.make('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef');

/**
 * A Score for that Track.
 */
const SCORE = ScoreId.make('fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210');

describe('The Show over the client', () => {
  it.effect('loads several Tracks in their order, each with the pause after it and the Score over it where it has them', () => {
    return Effect.gen(function* () {
      const { requests } = yield* againstRemote((stageRemote) => {
        return stageRemote.loadShow({
          tracks: [
            {
              music: MUSIC,
              pauseSeconds: ShowSeconds.make(2.5),
              score: SCORE,
              track: TRACK,
            },
            {
              track: TRACK,
            },
          ],
        });
      }, accepted);

      const expected = yield* readJson(
        '{"Command": {"Tracks": [{"Track": "ef7f372ade801a86f09a4dcf653ed8930113656e3d4a64cb0f6682c3eb9cd830", "Music": {"Music": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"}, "Score": {"Score": "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210"}, "PauseSeconds": {"PauseSeconds": 2.5}}, {"Track": "ef7f372ade801a86f09a4dcf653ed8930113656e3d4a64cb0f6682c3eb9cd830"}]}}',
      );

      assert.deepStrictEqual(bodiesOf(requests), [stageCallOf('LoadShow', expected)]);
    });
  });

  it.effect('fails with RemoteCommandInvalid, and sends nothing, where a Show has no Track, more than 100 or a Score without its music', () => {
    return Effect.gen(function* () {
      const lists = [
        [],
        Array.replicate(
          {
            track: TRACK,
          },
          101,
        ),
        [
          {
            score: SCORE,
            track: TRACK,
          },
        ],
      ];

      const refusals = yield* Effect.forEach(
        lists,
        (tracks) => {
          return againstRemote((stageRemote) => {
            return Effect.flip(
              stageRemote.loadShow({
                tracks,
              }),
            );
          }, accepted);
        },
        {
          concurrency: 1,
        },
      );

      assert.isTrue(
        Array.every(refusals, ({ requests, result }) => {
          return Predicate.isTagged(result, 'RemoteCommandInvalid') && Array.isReadonlyArrayEmpty(requests);
        }),
      );
    });
  });

  it.effect('reads its Tracks, which one plays and which one it jumps to, and why one is left out', () => {
    return Effect.gen(function* () {
      const { firstState } = yield* sessionQuotes;

      const show = yield* readJson(
        '{"Tracks": [{"Track": "ef7f372ade801a86f09a4dcf653ed8930113656e3d4a64cb0f6682c3eb9cd830", "Music": "", "Score": "", "StartSeconds": 0, "LengthSeconds": 215.5, "PauseSeconds": 2, "Failure": ""}, {"Track": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef", "Music": "", "Score": "", "StartSeconds": 217.5, "LengthSeconds": 905, "PauseSeconds": 0, "Failure": "The file is cut off."}], "TrackIndex": {"TrackIndex": 0}, "NextIndex": {}, "bIsNextReady": false, "JumpingToIndex": {"JumpingToIndex": 1}, "bIsLoading": false, "Failure": ""}',
      );

      const { result } = yield* againstRemote(
        (stageRemote) => {
          return stageRemote.state;
        },
        () => {
          return answered(200, {
            ReturnValue: Struct.assign(firstState.ReturnValue, {
              Phase: 'Pause',
              Show: show,
              ShowLengthSeconds: 1117.5,
              ShowSeconds: 216.5,
            }),
          });
        },
      );

      assert.deepStrictEqual([result.phase, result.showSeconds, result.showLengthSeconds], ['pause', 216.5, 1117.5]);
      assert.deepStrictEqual(result.show, {
        isLoading: false,
        isNextReady: false,
        jumpingToIndex: TrackIndex.make(1),
        trackIndex: TrackIndex.make(0),
        tracks: [
          {
            lengthSeconds: ShowSeconds.make(215.5),
            pauseSeconds: ShowSeconds.make(2),
            startSeconds: ShowSeconds.make(0),
            track: TRACK,
          },
          {
            failure: 'The file is cut off.',
            lengthSeconds: ShowSeconds.make(905),
            pauseSeconds: ShowSeconds.make(0),
            startSeconds: ShowSeconds.make(217.5),
            track: TrackId.make(MUSIC),
          },
        ],
      });
    });
  });
});
