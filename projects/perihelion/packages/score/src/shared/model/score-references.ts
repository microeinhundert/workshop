import { type ColourPreset, isPaletteName, picturesRefusal, repeatedNameRefusal, type ScreenDrawing, type ScreenPreset, type ScreenUse } from '@microeinhundert/perihelion-remote-control';
import { Array, HashSet, Option, Predicate, String } from 'effect';

import type { Lane } from '#src/shared/model/lane.ts';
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
  readonly screenPresets: readonly ScreenPreset[];
}

/**
 * A preset or a drawing, by its name.
 */
interface Named {
  readonly name: string;
}

/**
 * A name a Score gives a preset or a drawing by, and where it stands.
 */
interface GivenName {
  readonly name: string;
  readonly path: DocumentPath;
}

/**
 * The names that the fields of a name give in the Lanes and the screen presets of a Score.
 */
const givenNames = ({ lanes, screenPresets }: Naming, field: string): readonly GivenName[] => {
  const holders = {
    lanes,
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
 * Whether a `preset` is an entry's own, which names a screen preset. Every deeper one is a colour's.
 */
const isOfPicture = ({ path }: GivenName) => {
  return Option.exists(Array.get(path, path.length - ENTRY_DEPTH), (list) => {
    return list === 'entries';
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
const unknownRefusals = (names: readonly GivenName[], brought: readonly Named[], kind: string) => {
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
 * The presets and drawings that the Clips and the screen presets of a Score name and the Score does not bring.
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
 * A picture of a Clip and where it stands in its Score.
 */
interface StandingUse {
  readonly path: DocumentPath;
  readonly use: ScreenUse;
}

/**
 * Every picture that the Clips of some Lanes show.
 */
const usesIn = (lanes: readonly Lane[]): readonly StandingUse[] => {
  return Array.flatMap(lanes, (lane, laneIndex) => {
    if (lane.kind !== 'screens') {
      return [];
    }

    return Array.flatMap(lane.clips, ({ entries }, clipIndex) => {
      return Array.map(entries, (use, index) => {
        return {
          path: ['lanes', laneIndex, 'clips', clipIndex, 'entries', index],
          use,
        };
      });
    });
  });
};

/**
 * The pictures of a screen preset that draw too many pictures with what a Clip changes in their
 * layers. The client's own schemas check the layers of a preset and those of a Clip by themselves.
 */
export const presetStackRefusals = ({ lanes, screenPresets }: Naming): readonly Refusal[] => {
  return refusalsOf(usesIn(lanes), ({ path, use }) => {
    const shown = Array.findFirst(screenPresets, ({ name }) => {
      return Predicate.isNotUndefined(use.preset) && String.toLowerCase(name) === String.toLowerCase(use.preset);
    });

    return Option.flatMap(shown, ({ layers }) => {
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
