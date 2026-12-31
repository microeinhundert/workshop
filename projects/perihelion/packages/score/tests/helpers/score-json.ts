import { TrackId } from '@microeinhundert/perihelion-remote-control';
import { Array, Record, type Schema, Tuple } from 'effect';

/**
 * Some fields of a document as its JSON has them.
 */
export type JsonFields = {
  readonly [Key in string]: Schema.Json;
};

/**
 * The Track the documents of the tests are of.
 */
export const TRACK = TrackId.make('ef7f372ade801a86f09a4dcf653ed8930113656e3d4a64cb0f6682c3eb9cd830');

/**
 * The colour white, as the Stage reads it.
 */
export const WHITE: JsonFields = Record.fromEntries(
  Array.map(['R', 'G', 'B'], (channel) => {
    return Tuple.make(channel, 1);
  }),
);

/**
 * An Act of 32 beats, two phrases, with some fields in place of its own.
 */
export const actJson = (fields: JsonFields = {}): JsonFields => {
  return {
    AudienceRide: 0,
    Beats: 32,
    bIsChangedByHand: false,
    bIsCheered: false,
    Energy: 0.5,
    Id: 'act',
    Palette: {
      Primary: WHITE,
      Secondary: WHITE,
    },
    PhraseBeats: 16,
    WallRide: 0,
    ...fields,
  };
};

/**
 * A Score of one Act and nothing on its Lanes, with some fields in place of its own.
 */
export const scoreJson = (fields: JsonFields = {}): JsonFields => {
  return {
    Acts: [actJson()],
    ColourPresets: [],
    Drawings: [],
    Lanes: [],
    Looks: [],
    Positions: [],
    ScreenPresets: [],
    Song: {
      Title: 'Perihelion',
    },
    Track: TRACK,
    Version: 1,
    ...fields,
  };
};

/**
 * Where a Clip lies: its ID, its first beat and its length.
 */
type Place = readonly [id: string, startBeat: number, lengthBeats: number];

/**
 * A Clip of an effect, with some fields beside its place.
 */
export const effectClipJson = ([id, startBeat, lengthBeats]: Place, fields: JsonFields = {}): JsonFields => {
  return {
    bIsChangedByHand: false,
    Id: id,
    LengthBeats: lengthBeats,
    StartBeat: startBeat,
    ...fields,
  };
};

/**
 * A Clip that fades, without a fade of its own, with some fields beside its place.
 */
export const clipJson = (place: Place, fields: JsonFields): JsonFields => {
  return effectClipJson(place, {
    FadeInBeats: 0,
    FadeOutBeats: 0,
    ...fields,
  });
};

/**
 * An entry for the heads of the apron, with some fields beside its group.
 */
export const apronEntry = (fields: JsonFields = {}): JsonFields => {
  return {
    Group: {
      Group: 'Apron',
    },
    Parameters: {
      Dimmer: {
        Values: [1],
      },
    },
    ...fields,
  };
};

/**
 * A Clip of the apron that lights it, with some fields in place of its own.
 */
export const apronClip = (place: Place, fields: JsonFields = {}): JsonFields => {
  return clipJson(place, {
    Entries: [apronEntry()],
    ...fields,
  });
};

/**
 * A Lane of the apron.
 */
export const apronLane = (...clips: readonly JsonFields[]): JsonFields => {
  return {
    Clips: clips,
    Group: 'Apron',
    Id: 'apron',
    Kind: 'Fixtures',
  };
};

/**
 * A Score with one Lane of the apron.
 */
export const apronScore = (...clips: readonly JsonFields[]) => {
  return scoreJson({
    Lanes: [apronLane(...clips)],
  });
};

/**
 * A stored position of the apron, with some fields in place of its own.
 */
export const positionJson = (name: string, fields: JsonFields = {}): JsonFields => {
  return {
    bIsChangedByHand: false,
    Entries: [
      apronEntry({
        Parameters: {
          Pan: {
            Values: [-20, 20],
          },
        },
      }),
    ],
    Name: name,
    ...fields,
  };
};

/**
 * An entry that sends the apron to a stored position, with some fields in place of its own.
 */
export const positionEntry = (name: string, fields: JsonFields = {}): JsonFields => {
  return {
    Group: 'Apron',
    Position: name,
    ...fields,
  };
};

/**
 * A Look, with what it sets.
 */
export const lookJson = (name: string, fields: JsonFields): JsonFields => {
  return {
    bIsChangedByHand: false,
    Name: name,
    ...fields,
  };
};

/**
 * A Lane of Looks with one Clip, which plays one, with some fields in place of its own.
 */
export const looksLane = (look: string, fields: JsonFields = {}): JsonFields => {
  return {
    Clips: [
      clipJson(['look', 0, 8], {
        Look: look,
        ...fields,
      }),
    ],
    Id: 'looks',
    Kind: 'Looks',
  };
};

/**
 * A Clip of the LED wall that shows one picture, with some fields in place of its own.
 */
export const wallClip = (use: JsonFields, fields: JsonFields = {}) => {
  return clipJson(['wall', 0, 8], {
    Crossing: 'Cut',
    Entries: [
      {
        Surfaces: 'Wall',
        ...use,
      },
    ],
    ...fields,
  });
};

/**
 * The Lane of the LED wall.
 */
export const wallLane = (...clips: readonly JsonFields[]) => {
  return {
    Clips: clips,
    Id: 'wall',
    Kind: 'Screens',
    Surfaces: 'Wall',
  };
};

/**
 * A Score with one Clip on a Lane of the LED wall that shows one
 * picture, with some fields of the Score in place of its own.
 */
export const wallScore = (use: JsonFields, fields: JsonFields = {}) => {
  return scoreJson({
    Lanes: [wallLane(wallClip(use))],
    ...fields,
  });
};

/**
 * The music of a Track of 16 seconds at 120 BPM, with some fields in place of its own.
 */
export const musicJson = (fields: JsonFields = {}): JsonFields => {
  return {
    Energy: [0, 1],
    Grid: {
      Anchors: [
        {
          Beat: 0,
          Seconds: 0,
        },
      ],
      Tempo: 120,
    },
    LengthSeconds: 16,
    Onsets: [],
    Track: TRACK,
    Version: 1,
    ...fields,
  };
};
