import { type ColourPreset, isPaletteName, picturesRefusal, repeatedNameRefusal, type ScreenDrawing, type ScreenPreset, type ScreenUse } from '@microeinhundert/perihelion-remote-control';
import { Array, HashSet, Option, Predicate, String, Struct } from 'effect';

import { foundByName } from '#src/shared/model/found-by-name.ts';
import type { Lane } from '#src/shared/model/lane.ts';
import type { Look } from '#src/shared/model/look.ts';
import { valuesNamed } from '#src/shared/model/named-values.ts';
import { type DocumentPath, heldBy, type Refusal, refusalsOf, refusedBy, refusedUnless } from '#src/shared/model/refusal.ts';
import { saidRefusals } from '#src/shared/model/said-values.ts';

/**
 * A Score, as far as the names in it go.
 */
export interface Naming {
  readonly colourPresets: readonly ColourPreset[];
  readonly drawings: readonly ScreenDrawing[];
  readonly lanes: readonly Lane[];
  readonly looks: readonly Look[];
  readonly screenPresets: readonly ScreenPreset[];
}

/**
 * A preset or a drawing, by its name.
 */
interface Named {
  readonly name: string;
}

/**
 * A name a Score gives something it brings by, and where it stands.
 */
interface GivenName {
  readonly name: string;
  readonly path: DocumentPath;
}

/**
 * The names that the fields of a name give in the Lanes, the Looks and the screen presets of a Score.
 */
const givenNames = ({ lanes, looks, screenPresets }: Naming, field: string): readonly GivenName[] => {
  const holders = {
    lanes,
    looks,
    screenPresets,
  };

  return Array.flatMap(valuesNamed(holders, field), ({ path, value }) => {
    if (!Predicate.isString(value)) {
      return [];
    }

    return [
      {
        name: value,
        path,
      },
    ];
  });
};

/**
 * How far before its end the path of an entry's own field names the list of entries.
 */
const ENTRY_DEPTH = 3;

/**
 * The lists that have the entries of a Clip and the pictures of a Look.
 */
const PICTURE_LISTS: DocumentPath = ['entries', 'screens'];

/**
 * Whether a `preset` is an entry's own, which names a screen preset. Every deeper one is a colour's.
 */
const isOfPicture = ({ path }: GivenName) => {
  return Option.exists(Array.get(path, path.length - ENTRY_DEPTH), (list) => {
    return Array.contains(PICTURE_LISTS, list);
  });
};

/**
 * What a Score brings in place of a name it does not, for whoever repairs it.
 */
const broughtText = (brought: readonly Named[]) => {
  if (Array.isReadonlyArrayEmpty(brought)) {
    return 'and none at all';
  }

  const names = Array.map(brought, ({ name }) => {
    return name;
  });

  return `but ${Array.join(names, ', ')}`;
};

/**
 * The names a Score gives that none of what it brings has, capitals aside. `kind` says what they are the names of.
 */
export const unknownRefusals = (names: readonly GivenName[], brought: readonly Named[], kind: string) => {
  const known = HashSet.fromIterable(
    Array.map(brought, ({ name }) => {
      return String.toLowerCase(name);
    }),
  );

  const instead = broughtText(brought);

  return refusalsOf(names, ({ name, path }) => {
    return refusedUnless(
      HashSet.has(known, String.toLowerCase(name)),
      refusedBy('known-names', {
        issue: `the Score brings no ${kind} ${name}, ${instead}`,
        path,
      }),
    );
  });
};

/**
 * The presets and drawings that the Clips, the Looks and the
 * screen presets of a Score name and the Score does not bring.
 */
export const referenceRefusals = (score: Naming): readonly Refusal[] => {
  const presetNames = givenNames(score, 'preset');
  const pictureNames = Array.filter(presetNames, isOfPicture);

  const colourNames = Array.filter(presetNames, (given) => {
    return !isOfPicture(given) && !isPaletteName(given.name);
  });

  return Array.flatten([unknownRefusals(colourNames, score.colourPresets, 'colour preset'), unknownRefusals(pictureNames, score.screenPresets, 'screen preset'), unknownRefusals(givenNames(score, 'drawing'), score.drawings, 'drawing')]);
};

/**
 * A picture of a Clip or a Look and where it stands in its Score.
 */
interface StandingUse {
  readonly path: DocumentPath;
  readonly use: ScreenUse;
}

/**
 * The pictures of a list, by where the list stands.
 */
const standingIn = (uses: readonly ScreenUse[], list: DocumentPath): readonly StandingUse[] => {
  return Array.map(uses, (use, index) => {
    return {
      path: [...list, index],
      use,
    };
  });
};

/**
 * Every picture that the Clips of some Lanes and some Looks show.
 */
const usesIn = ({ lanes, looks }: Naming): readonly StandingUse[] => {
  const inLanes = Array.flatMap(lanes, (lane, laneIndex) => {
    if (lane.kind !== 'screens') {
      return [];
    }

    return Array.flatMap(lane.clips, ({ entries }, clipIndex) => {
      return standingIn(entries, ['lanes', laneIndex, 'clips', clipIndex, 'entries']);
    });
  });

  const inLooks = Array.flatMap(looks, ({ screens = [] }, index) => {
    return standingIn(screens, ['looks', index, 'screens']);
  });

  return [...inLanes, ...inLooks];
};

/**
 * The pictures of a screen preset that draw too many pictures with what a Clip or a Look changes in
 * their layers. The client's own schemas check the layers of a preset and those of an entry by themselves.
 */
export const presetStackRefusals = (score: Naming): readonly Refusal[] => {
  const layersOf = foundByName(score.screenPresets, Struct.get('layers'));

  return refusalsOf(usesIn(score), ({ path, use }) => {
    const shown = Option.flatMap(Option.fromUndefinedOr(use.preset), layersOf);

    return Option.flatMap(shown, (layers) => {
      return Option.map(heldBy('picture-budget', picturesRefusal(layers, use.overrides)), ({ issue }) => {
        return {
          issue,
          path: [...path, 'overrides'],
        };
      });
    });
  });
};

/**
 * The colour presets with a name of the palette's two colours, which are always there.
 */
export const paletteNameRefusals = (presets: readonly ColourPreset[]): readonly Refusal[] => {
  return refusalsOf(presets, ({ name }, index) => {
    return refusedUnless(
      !isPaletteName(name),
      refusedBy('palette-names', {
        issue: `${name} is a colour of the palette, which each Act gives`,
        path: ['colourPresets', index, 'name'],
      }),
    );
  });
};

/**
 * The presets and drawings that have the name of one before them,
 * the first of each list, and what the presets say in vain.
 */
export const broughtRefusals = ({ colourPresets, drawings, screenPresets }: Naming): readonly Refusal[] => {
  const repeated = Array.getSomes([heldBy('one-name-once', repeatedNameRefusal('colourPresets', colourPresets)), heldBy('one-name-once', repeatedNameRefusal('screenPresets', screenPresets)), heldBy('one-name-once', repeatedNameRefusal('drawings', drawings))]);

  return [...repeated, ...saidRefusals(screenPresets, ['screenPresets'])];
};
