import { Arbitrary, Array, Schema, Struct } from 'effect';

import { anyOf } from '#tests/helpers/any-of.ts';
import { PlayedScore } from '#tests/helpers/player/played-documents.ts';

/**
 * Whole numbers from one to another.
 */
const whole = (minimum: number, maximum: number) => {
  return Schema.Int.check(
    Schema.isBetween({
      maximum,
      minimum,
    }),
  );
};

/**
 * The groups that are played, and how many heads each has here.
 */
export const GROUPS = [
  {
    count: 7,
    group: 'Apron',
  },
  {
    count: 5,
    group: 'BackRow',
  },
];

/**
 * The groups that are played.
 */
const Group = Schema.Literals(['Apron', 'BackRow']);

/**
 * The heads of a group, as an entry with channels names them.
 */
const GroupHeads = Schema.Struct({
  Group,
});

/**
 * How an entry spreads its values over its heads.
 */
const Spreading = Schema.Struct({
  bIsPanMirrored: Schema.optionalKey(Schema.Boolean),
  bIsTiltMirrored: Schema.optionalKey(Schema.Boolean),
  Blocks: Schema.optionalKey(whole(1, 2)),
  Every: Schema.optionalKey(whole(1, 3)),
  Groups: Schema.optionalKey(whole(1, 3)),
  Offset: Schema.optionalKey(whole(0, 2)),
  Wings: Schema.optionalKey(whole(1, 3)),
});

/**
 * One to three values of a channel, spread or stepped.
 */
const valuesFrom = (minimum: number, maximum: number) => {
  return Schema.Struct({
    bIsStepped: Schema.optionalKey(Schema.Boolean),
    Values: Schema.NonEmptyArray(whole(minimum, maximum)).check(Schema.isMaxLength(3)),
  });
};

/**
 * An entry of a stored position.
 */
const StoredEntry = Schema.Struct({
  Group: GroupHeads,
  Parameters: Schema.Struct({
    Pan: Schema.optionalKey(valuesFrom(-90, 90)),
    Tilt: Schema.optionalKey(valuesFrom(0, 90)),
  }),
  Selection: Schema.optionalKey(Spreading),
});

/**
 * An entry that sends heads to the stored position, all of a group or some.
 */
const SendingEntry = Schema.Union([
  Schema.Struct({
    Group,
    Position: Schema.Literal('Fan'),
    Selection: Schema.optionalKey(
      Schema.Struct({
        Every: Schema.optionalKey(whole(1, 3)),
        Offset: Schema.optionalKey(whole(0, 2)),
      }),
    ),
  }),
  Schema.Struct({
    Group,
    Index: whole(0, 4),
    Position: Schema.Literal('fan'),
  }),
]);

/**
 * A swing about where a head points.
 */
const Swinging = Schema.Struct({
  Swing: Schema.Struct({
    Beats: whole(1, 8),
    Steps: Schema.Tuple([
      Schema.Struct({
        Value: whole(-20, 0),
      }),
      Schema.Struct({
        Value: whole(0, 20),
      }),
    ]),
  }),
});

/**
 * An entry that sets light and where heads point.
 */
const SettingEntry = Schema.Struct({
  Group: GroupHeads,
  Parameters: Schema.Struct({
    Dimmer: Schema.optionalKey(
      Schema.Struct({
        Values: Schema.NonEmptyArray(Schema.Literals([0, 0.5, 1])).check(Schema.isMaxLength(2)),
      }),
    ),
    Pan: Schema.optionalKey(Schema.Union([valuesFrom(-90, 90), Swinging])),
    StaticGobo: Schema.optionalKey(
      Schema.Struct({
        Values: Schema.Tuple([whole(0, 5)]),
      }),
    ),
    Tilt: Schema.optionalKey(Swinging),
    Zoom: Schema.optionalKey(valuesFrom(6, 50)),
  }),
  Selection: Schema.optionalKey(Spreading),
});

/**
 * One to four entries for heads.
 */
const Entries = Schema.NonEmptyArray(Schema.Union([SendingEntry, SettingEntry])).check(Schema.isMaxLength(4));

/**
 * How a Clip fades and answers the music.
 */
const PLAYING = {
  FadeInBeats: Schema.Literals([0, 1, 2]),
  FadeOutBeats: Schema.Literals([0, 0, 1]),
  FadeRampBeats: Schema.optionalKey(Schema.Literals([0.25, 1])),
  OffsetBeats: Schema.optionalKey(whole(0, 3)),
  Reaction: Schema.optionalKey(
    Schema.Struct({
      Kind: Schema.Literal('Energy'),
      LoudLevel: Schema.Literal(1),
      QuietLevel: Schema.Literal(0.5),
    }),
  ),
};

/**
 * Two Lanes of heads with a Lane of Looks between them.
 */
const Drawn = Schema.Struct({
  looks: Schema.Tuple([Entries, Entries]),
  over: Schema.Array(
    Schema.Struct({
      ...PLAYING,
      Entries,
    }),
  ).check(Schema.isMaxLength(2)),
  played: Schema.NonEmptyArray(
    Schema.Struct({
      ...PLAYING,
      Look: Schema.Literals(['Low', 'High']),
    }),
  ).check(Schema.isMaxLength(3)),
  position: Schema.NonEmptyArray(StoredEntry).check(Schema.isMaxLength(3)),
  under: Schema.Array(
    Schema.Struct({
      ...PLAYING,
      Entries,
    }),
  ).check(Schema.isMaxLength(2)),
});

/**
 * How long each Clip is, beats.
 */
const CLIP_BEATS = 4;

/**
 * How many beats the Lanes take at most.
 */
export const PLAYED_BEATS = 16;

/**
 * A Lane with some Clips that touch, the first of which starts at a beat.
 */
const laneFrom = (start: number, clips: readonly object[]) => {
  return {
    Clips: Array.map(clips, (clip, index) => {
      return {
        ...clip,
        LengthBeats: CLIP_BEATS,
        StartBeat: start + index * CLIP_BEATS,
      };
    }),
  };
};

/**
 * What a Score plays, without its Acts and its presets.
 */
const PlayedLanes = Schema.Struct(Struct.pick(PlayedScore.fields, ['Lanes', 'Looks', 'Positions']));

/**
 * Any Lanes of two groups, whose Clips and Looks name one stored position.
 */
export const anyPlayed = Arbitrary.map(anyOf(Drawn), ({ looks: [low, high], over, played, position, under }) => {
  return Schema.decodeUnknownEffect(PlayedLanes)({
    Lanes: [laneFrom(1, under), laneFrom(0, played), laneFrom(3, over)],
    Looks: [
      {
        Fixtures: low,
        Name: 'Low',
      },
      {
        Fixtures: high,
        Name: 'High',
      },
    ],
    Positions: [
      {
        Entries: position,
        Name: 'Fan',
      },
    ],
  });
});
