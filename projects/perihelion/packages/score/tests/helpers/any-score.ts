import { ColourPreset, DrawingName, FixtureGroup, isPaletteName, LayerName, Level, LightColour, MOST_BEATS, PresetName, ScreenDrawing, ScreenPreset, ScreenPresetName, SvgText } from '@microeinhundert/perihelion-remote-control';
import { Arbitrary, Array, Equivalence, Option, Predicate, Schema, String, Struct } from 'effect';

import { ActId, actOf } from '#src/shared/model/act.ts';
import type { Lane } from '#src/shared/model/lane.ts';
import type { Look } from '#src/shared/model/look.ts';
import { valuesNamed } from '#src/shared/model/named-values.ts';
import { Score, SCORE_VERSION } from '#src/shared/model/score.ts';
import { WholeBeats } from '#src/shared/model/show-time.ts';
import { Song } from '#src/shared/model/song.ts';
import { STAGE_PARTS } from '#src/shared/model/stage-parts.ts';
import { anyLane } from '#tests/helpers/any-lanes.ts';
import { anyOf } from '#tests/helpers/any-of.ts';
import { anyLook, anyPosition } from '#tests/helpers/any-stored.ts';
import { TRACK } from '#tests/helpers/score-json.ts';

/**
 * The colour of every preset a Score brings here.
 */
const ORANGE = LightColour.make({
  blue: Level.make(0),
  green: Level.make(0.5),
  red: Level.make(1),
});

/**
 * Whether two names are one, capitals aside.
 */
const isSameName = Equivalence.mapInput(Equivalence.String, (name: string) => {
  return String.toLowerCase(name);
});

/**
 * The names that the fields of a name give in the Lanes, each once.
 */
const namesIn = (lanes: Schema.Json, field: string) => {
  const given = Array.map(valuesNamed(lanes, field), ({ value }) => {
    return value;
  });

  return Array.dedupeWith(Array.filter(given, Predicate.isString), isSameName);
};

/**
 * The colour presets of some names, but for the colours of the palette.
 */
const coloursOf = (names: readonly string[]) => {
  const stored = Array.filter(names, Predicate.not(isPaletteName));

  return Array.map(stored, (name) => {
    return ColourPreset.make({
      color: ORANGE,
      name: PresetName.make(name),
    });
  });
};

/**
 * The screen presets of some names.
 */
const picturesOf = (names: readonly string[]) => {
  return Array.map(names, (name) => {
    return ScreenPreset.make({
      layers: [
        {
          generator: 'rings',
          name: LayerName.make('Base'),
        },
      ],
      name: ScreenPresetName.make(name),
    });
  });
};

/**
 * The drawings of some names.
 */
const drawingsOf = (names: readonly string[]) => {
  return Array.map(names, (name) => {
    return ScreenDrawing.make({
      name: DrawingName.make(name),
      svg: SvgText.make('<svg/>'),
    });
  });
};

/**
 * An Act of the format.
 */
const StageAct = actOf(STAGE_PARTS);

/**
 * Any Act without its drop, which rarely lands in the phrase and lifts no higher than the energy goes.
 */
const anyAct = Arbitrary.map(anyOf(StageAct), Struct.omit(['drop']));

/**
 * Two Acts, the one with a drop and the other without, that fill the longest Show together.
 */
const twoActs = Arbitrary.map(Arbitrary.all([anyAct, anyAct]), ([first, second]) => {
  const beats = WholeBeats.make(MOST_BEATS / 2);

  return [
    {
      ...first,
      beats,
      drop: {
        beat: 0,
        lift: 1 - first.energy,
      },
      id: ActId.make('first'),
    },
    {
      ...second,
      beats,
      id: ActId.make('second'),
    },
  ];
});

/**
 * The kind of a Lane of smoke that a Score with a Lane of another kind may have beside it.
 */
const smokeBeside = (kind: Lane['kind']) => {
  if (kind !== 'smoke-bed') {
    return 'smoke-bed';
  }

  return 'smoke-columns';
};

/**
 * What a person changed and removed: a colour that the Score brings, if there is one, and a Look that it does not.
 */
const byHandOf = (colours: readonly ColourPreset[]) => {
  const removed = {
    looks: ['Gone'],
  };

  return Option.match(Array.head(colours), {
    onNone: () => {
      return {
        removed,
      };
    },
    onSome: ({ name }) => {
      return {
        changed: {
          colourPresets: [name],
        },
        removed,
      };
    },
  });
};

/**
 * The Look that a Score brings where a Lane of its kind plays it. One takes long to draw, so no other Score has one.
 */
const looksFor = (kind: Lane['kind']): Arbitrary.Arbitrary<readonly Look[]> => {
  if (kind !== 'looks') {
    return Arbitrary.Constant([]);
  }

  return Arbitrary.map(anyLook('Low'), Array.of);
};

/**
 * Any Score of the longest Show with a Lane of one kind and one of the smoke: two Acts, and what its
 * Clips and its Looks name. Each preset is brought as a colour and as a picture, which do not meet.
 */
export const anyScoreWith = (kind: Lane['kind']) => {
  const parts = Arbitrary.all({
    acts: twoActs,
    lane: anyLane(kind),
    looks: looksFor(kind),
    position: anyPosition('Centre', FixtureGroup.literals),
    smoke: anyLane(smokeBeside(kind)),
    song: anyOf(Song),
  });

  return Arbitrary.map(parts, ({ acts, lane, looks, position, smoke, song }) => {
    const naming = [lane, ...looks];
    const presets = namesIn(naming, 'preset');
    const colourPresets = coloursOf(presets);

    return {
      acts,
      byHand: byHandOf(colourPresets),
      colourPresets,
      drawings: drawingsOf(namesIn(naming, 'drawing')),
      lanes: [lane, smoke],
      looks,
      positions: [position],
      screenPresets: picturesOf(presets),
      song,
      track: TRACK,
      version: SCORE_VERSION,
    };
  }).pipe(Arbitrary.filter(Schema.is(Score)));
};
