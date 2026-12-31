import { Schema } from 'effect';

/**
 * A list of numbers.
 */
const Numbers = Schema.Array(Schema.Finite);

/**
 * A phaser or a swing of a channel of numbers, as the file writes it.
 */
export const PlayedPhaser = Schema.Struct({
  Beats: Schema.optionalKey(Schema.Finite),
  Phases: Schema.optionalKey(Numbers),
  Steps: Schema.Array(
    Schema.Struct({
      Transition: Schema.optionalKey(Schema.Finite),
      Value: Schema.Finite,
      Width: Schema.optionalKey(Schema.Finite),
    }),
  ),
});

/**
 * A phaser or a swing of a channel of numbers.
 */
export type PlayedPhaser = typeof PlayedPhaser.Type;

/**
 * What an entry sets a channel of numbers to.
 */
export const PlayedChannel = Schema.Struct({
  bIsStepped: Schema.optionalKey(Schema.Boolean),
  Phaser: Schema.optionalKey(PlayedPhaser),
  Swing: Schema.optionalKey(PlayedPhaser),
  Values: Schema.optionalKey(Numbers),
});

/**
 * What an entry sets a channel of numbers to.
 */
export type PlayedChannel = typeof PlayedChannel.Type;

/**
 * The rules of a selection that the player here knows: it counts single heads alone.
 */
export const PlayedSelection = Schema.Struct({
  bIsPanMirrored: Schema.optionalKey(Schema.Boolean),
  bIsTiltMirrored: Schema.optionalKey(Schema.Boolean),
  Blocks: Schema.optionalKey(Schema.Finite),
  Every: Schema.optionalKey(Schema.Finite),
  Groups: Schema.optionalKey(Schema.Finite),
  Offset: Schema.optionalKey(Schema.Finite),
  Wings: Schema.optionalKey(Schema.Finite),
});

/**
 * The rules of a selection.
 */
export type PlayedSelection = typeof PlayedSelection.Type;

/**
 * An entry for some heads. The colour is a name alone: `Key`, `Accent` or a preset of the Score.
 */
const PlayedEntry = Schema.Struct({
  Parameters: Schema.StructWithRest(
    Schema.Struct({
      Color: Schema.optionalKey(
        Schema.Struct({
          Values: Schema.Tuple([
            Schema.Struct({
              Preset: Schema.String,
            }),
          ]),
        }),
      ),
    }),
    [Schema.Record(Schema.String, Schema.Unknown)],
  ),
  Selection: Schema.optionalKey(PlayedSelection),
});

/**
 * An entry for some heads.
 */
export type PlayedEntry = typeof PlayedEntry.Type;

/**
 * How a Clip answers the music.
 */
const PlayedReaction = Schema.Union([
  Schema.Struct({
    Kind: Schema.Literal('Strike'),
    Onset: Schema.String,
    RingBeats: Schema.Finite,
  }),
  Schema.Struct({
    Kind: Schema.Literal('Step'),
    Onset: Schema.String,
  }),
  Schema.Struct({
    Kind: Schema.Literal('Energy'),
    LoudLevel: Schema.Finite,
    QuietLevel: Schema.Finite,
  }),
]);

/**
 * How a Clip answers the music.
 */
export type PlayedReaction = typeof PlayedReaction.Type;

/**
 * A Clip of heads.
 */
export const PlayedClip = Schema.Struct({
  Entries: Schema.Array(PlayedEntry),
  FadeInBeats: Schema.Finite,
  FadeOutBeats: Schema.Finite,
  LengthBeats: Schema.Finite,
  OffsetBeats: Schema.optionalKey(Schema.Finite),
  Reaction: Schema.optionalKey(PlayedReaction),
  StartBeat: Schema.Finite,
});

/**
 * A Clip of heads.
 */
export type PlayedClip = typeof PlayedClip.Type;

/**
 * A Lane of heads.
 */
const PlayedLane = Schema.Struct({
  Clips: Schema.Array(PlayedClip),
  Group: Schema.String,
});

/**
 * A Lane of heads.
 */
export type PlayedLane = typeof PlayedLane.Type;

/**
 * A colour, as the file writes it.
 */
const PlayedColour = Schema.Struct({
  blue: Schema.Finite,
  green: Schema.Finite,
  red: Schema.Finite,
}).pipe(
  Schema.encodeKeys({
    blue: 'B',
    green: 'G',
    red: 'R',
  }),
);

/**
 * A colour.
 */
export type PlayedColour = typeof PlayedColour.Type;

/**
 * An Act.
 */
const PlayedAct = Schema.Struct({
  Beats: Schema.Finite,
  Drop: Schema.optionalKey(
    Schema.Struct({
      Beat: Schema.Finite,
      Lift: Schema.Finite,
    }),
  ),
  Energy: Schema.Finite,
  Id: Schema.String,
  Palette: Schema.Struct({
    Primary: PlayedColour,
    Secondary: PlayedColour,
  }),
  PhraseBeats: Schema.Finite,
});

/**
 * An Act.
 */
export type PlayedAct = typeof PlayedAct.Type;

/**
 * A Score whose Lanes are all of heads.
 */
export const PlayedScore = Schema.Struct({
  Acts: Schema.NonEmptyArray(PlayedAct),
  ColourPresets: Schema.Array(
    Schema.Struct({
      Color: PlayedColour,
      Name: Schema.String,
    }),
  ),
  Lanes: Schema.Array(PlayedLane),
});

/**
 * A Score whose Lanes are all of heads.
 */
export type PlayedScore = typeof PlayedScore.Type;
