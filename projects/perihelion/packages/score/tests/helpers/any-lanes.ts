import { LookupTable } from '@microeinhundert/effect-kit';
import { ConfettiPieces, CrossingBeats, GapColumn, JetMask, Level, SelectionCount } from '@microeinhundert/perihelion-remote-control';
import { Arbitrary, Array, Number, Schema, Struct } from 'effect';

import { ClipId } from '#src/shared/model/clip.ts';
import { Lane } from '#src/shared/model/lane.ts';
import { valuesNamed } from '#src/shared/model/named-values.ts';
import { Reaction } from '#src/shared/model/reaction.ts';
import { ClipBeats, FadeBeats, OffsetBeats, ShowBeat } from '#src/shared/model/show-time.ts';
import { STAGE_PARTS } from '#src/shared/model/stage-parts.ts';
import { LookName, PositionName } from '#src/shared/model/stored-names.ts';
import { anyEntry } from '#tests/helpers/any-entries.ts';
import { anyOf, fewOf } from '#tests/helpers/any-of.ts';
import { naming } from '#tests/helpers/named-entries.ts';

/**
 * The beats a Clip has to itself in its Lane.
 */
const SLOT_BEATS = 128;

/**
 * What a Clip is laid out by: its length and its fades, as shares of the most each may be.
 */
const Shares = Schema.Struct({
  fadeIn: Level,
  fadeOut: Level,
  isChangedByHand: Schema.Boolean,
  length: Level,
});

/**
 * What a Clip is laid out by.
 */
type Shares = typeof Shares.Type;

/**
 * Where the Clip of a slot lies in its Lane.
 */
const placeOf = (lane: string, slot: number, { isChangedByHand, length }: Shares) => {
  return {
    id: ClipId.make(`${lane}-${slot}`),
    isChangedByHand,
    lengthBeats: ClipBeats.make(Number.max(1, SLOT_BEATS * length)),
    startBeat: ShowBeat.make(slot * SLOT_BEATS),
  };
};

/**
 * Clips that fade and hold one entry, each entry changed to what the Clip's Lane plays.
 */
const fadingClips = <Entry extends Schema.Json>(lane: string, entry: Schema.Codec<Entry, unknown>) => {
  // The Clips share one entry: most random entries contradict
  // themselves and are drawn anew, with all drawn beside them.
  const parts = Arbitrary.all({
    entry: anyEntry(entry),
    laid: fewOf(anyOf(Shares)),
  });

  return Arbitrary.map(parts, ({ entry: drawn, laid }) => {
    return Array.map(laid, (shares, slot) => {
      const place = placeOf(lane, slot, shares);

      return {
        ...place,
        entries: [drawn],
        fadeInBeats: FadeBeats.make((place.lengthBeats / 2) * shares.fadeIn),
        fadeOutBeats: FadeBeats.make((place.lengthBeats / 2) * shares.fadeOut),
      };
    });
  });
};

/**
 * A Clip that may answer the music.
 */
interface Answering {
  readonly entries: Schema.JsonArray;
}

/**
 * The fields of which an entry needs one for a kind of reaction to change something.
 */
const ANSWERING = LookupTable.make({
  energy: ['dimmer', 'intensity', 'layers', 'level', 'plates', 'preset'],
  step: ['phaser', 'swing'],
  strike: ['dimmer', 'intensity', 'layers', 'level', 'plates', 'preset'],
});

/**
 * Whether a Clip of lights has what a reaction changes.
 */
const answers = ({ entries }: Answering, { kind }: Reaction) => {
  return Array.some(ANSWERING.get(kind), (name) => {
    return Array.isReadonlyArrayNonEmpty(valuesNamed(entries, name));
  });
};

/**
 * The same Clips with an offset, and with a reaction to the music where they have what it changes.
 */
const reacting = <Held extends Answering>(clips: Arbitrary.Arbitrary<readonly Held[]>) => {
  return Arbitrary.map(Arbitrary.all([clips, anyOf(Reaction), anyOf(OffsetBeats)]), ([held, reaction, offsetBeats]) => {
    return Array.map(held, (clip) => {
      if (!answers(clip, reaction)) {
        return {
          ...clip,
          offsetBeats,
        };
      }

      return {
        ...clip,
        offsetBeats,
        reaction,
      };
    });
  });
};

/**
 * A Lane of a kind with some Clips and nothing beside them.
 */
const laneOf = <Held>(kind: Lane['kind'], clips: Arbitrary.Arbitrary<Held>) => {
  return Arbitrary.map(clips, (held) => {
    return {
      clips: held,
      kind,
    };
  });
};

/**
 * A Lane of an effect, with what else its Clips say.
 */
const effectLane = <Fields extends object>(kind: Lane['kind'], fields: Schema.Codec<Fields, unknown>) => {
  const parts = Arbitrary.all({
    said: anyOf(fields),
    shares: anyOf(Shares),
  });

  const clips = Arbitrary.map(fewOf(parts), (laid) => {
    return Array.map(laid, ({ said, shares }, slot) => {
      return Struct.assign(placeOf(kind, slot, shares), said);
    });
  });

  return laneOf(kind, clips);
};

/**
 * A Lane of a group of heads, whose entries name the group. The last of each Clip sends some to a stored position.
 */
const fixturesLane = Arbitrary.map(Arbitrary.all([anyOf(STAGE_PARTS.fixtureGroup), anyOf(SelectionCount), reacting(fadingClips('fixtures', STAGE_PARTS.fixtureEntry))]), ([group, every, clips]) => {
  const named = naming(
    clips,
    {
      group,
    },
    ['id'],
  );

  return {
    clips: Array.map(named, (clip) => {
      return {
        ...clip,
        entries: [
          ...clip.entries,
          {
            group,
            position: PositionName.make('Centre'),
            selection: {
              every,
            },
          },
        ],
      };
    }),
    group,
    kind: 'fixtures',
  };
});

/**
 * What a Lane of lasers plays: a bank or a gap column.
 */
const LasersPlayed = Schema.Union([
  Schema.Struct({
    bank: STAGE_PARTS.laserBank,
  }),
  Schema.Struct({
    gap: GapColumn,
  }),
]);

/**
 * A Lane of a bank or a gap column of lasers, whose entries name the same.
 */
const lasersLane = Arbitrary.map(Arbitrary.all([anyOf(LasersPlayed), reacting(fadingClips('lasers', STAGE_PARTS.laserEntry))]), ([played, clips]) => {
  return {
    ...played,
    clips: naming(clips, played, ['bank', 'gap', 'index']),
    kind: 'lasers',
  };
});

/**
 * The fade in of a Clip that comes in by a crossing. A cut takes no time.
 */
const crossingBeatsOf = (crossing: string, beats: number) => {
  if (crossing !== 'cut') {
    return CrossingBeats.make(beats);
  }

  return CrossingBeats.make(0);
};

/**
 * A Lane of a group of LED panels, whose entries cover the group and leave to the Clip how they come in.
 */
const screensLane = Arbitrary.map(Arbitrary.all([anyOf(STAGE_PARTS.surfaces), anyOf(STAGE_PARTS.crossingKind), reacting(fadingClips('screens', STAGE_PARTS.screenUse))]), ([surfaces, crossing, clips]) => {
  const shown = naming(
    clips,
    {
      surfaces,
    },
    ['crossing', 'isResynced'],
  );

  return {
    clips: Array.map(shown, (clip) => {
      return {
        ...clip,
        crossing,
        fadeInBeats: crossingBeatsOf(crossing, clip.fadeInBeats),
      };
    }),
    kind: 'screens',
    surfaces,
  };
});

/**
 * What a Clip of a Look says beside its place and its fades.
 */
const LookPlayed = Schema.Struct({
  crossing: Schema.optionalKey(STAGE_PARTS.crossingKind),
  offsetBeats: Schema.optionalKey(OffsetBeats),
  reaction: Schema.optionalKey(Reaction),
});

/**
 * A Lane of Looks, whose Clips all play one.
 */
const looksLane = Arbitrary.map(
  fewOf(
    Arbitrary.all({
      said: anyOf(LookPlayed),
      shares: anyOf(Shares),
    }),
  ),
  (laid) => {
    return {
      clips: Array.map(laid, ({ said, shares }, slot) => {
        const place = placeOf('looks', slot, shares);

        return {
          ...place,
          ...said,
          fadeInBeats: crossingBeatsOf(said.crossing ?? 'cross', Number.min(64, (place.lengthBeats / 2) * shares.fadeIn)),
          fadeOutBeats: FadeBeats.make((place.lengthBeats / 2) * shares.fadeOut),
          look: LookName.make('Low'),
        };
      }),
      kind: 'looks',
    };
  },
);

/**
 * The Lane of the confetti, with the one shot a Show may have.
 */
const confettiLane = Arbitrary.map(
  effectLane(
    'confetti',
    Schema.Struct({
      confettiPieces: Schema.optionalKey(ConfettiPieces),
    }),
  ),
  Struct.evolve({
    clips: Array.take(1),
  }),
);

/**
 * What a Clip of a plain effect says beside its place.
 */
const Nothing = Schema.Struct({});

/**
 * A Lane of each kind with a Clip or two.
 */
const LANES = LookupTable.make({
  confetti: confettiLane,
  fixtures: fixturesLane,
  flames: effectLane(
    'flames',
    Schema.Struct({
      flameLevel: Schema.optionalKey(Level),
    }),
  ),
  flown: laneOf('flown', fadingClips('flown', STAGE_PARTS.flownEntry)),
  jets: effectLane(
    'jets',
    Schema.Struct({
      jetMask: Schema.optionalKey(JetMask),
    }),
  ),
  lasers: lasersLane,
  looks: looksLane,
  'pixel-lines': laneOf('pixel-lines', reacting(fadingClips('pixel-lines', STAGE_PARTS.pixelLineEntry))),
  rails: laneOf('rails', fadingClips('rails', STAGE_PARTS.railEntry)),
  screens: screensLane,
  'smoke-bed': effectLane('smoke-bed', Nothing),
  'smoke-columns': effectLane('smoke-columns', Nothing),
  sparks: effectLane('sparks', Nothing),
  strobes: laneOf('strobes', reacting(fadingClips('strobes', STAGE_PARTS.strobeEntry))),
});

/**
 * Beats after the last Clip of a Lane that a person emptied.
 */
const KEPT_EMPTY = [
  {
    lengthBeats: ClipBeats.make(SLOT_BEATS / 2),
    startBeat: ShowBeat.make(SLOT_BEATS * 2),
  },
];

/**
 * Any Lane of a kind that the format takes. An entry whose group
 * was changed may name a head that the group does not have.
 */
export const anyLane = (kind: Lane['kind']) => {
  const lane: Arbitrary.Arbitrary<object> = LANES.get(kind);

  const known = Arbitrary.map(lane, (held) => {
    return {
      ...held,
      id: kind,
      keptEmpty: KEPT_EMPTY,
    };
  });

  return Arbitrary.filter(known, Schema.is(Lane));
};
