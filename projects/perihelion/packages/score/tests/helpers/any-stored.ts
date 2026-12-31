import { Arbitrary, Array, Schema } from 'effect';

import { Look } from '#src/shared/model/look.ts';
import { STAGE_PARTS } from '#src/shared/model/stage-parts.ts';
import { StoredPosition } from '#src/shared/model/stored-position.ts';
import { anyEntry } from '#tests/helpers/any-entries.ts';
import { anyOf } from '#tests/helpers/any-of.ts';
import { namingGroup } from '#tests/helpers/named-entries.ts';

/**
 * What a Look sets here: heads, trusses, panels and Strobes.
 */
const PARTS = Arbitrary.all({
  fixture: anyEntry(STAGE_PARTS.fixtureEntry),
  group: anyOf(STAGE_PARTS.fixtureGroup),
  isChangedByHand: anyOf(Schema.Boolean),
  rail: anyEntry(STAGE_PARTS.railEntry),
  screen: anyEntry(STAGE_PARTS.screenUse),
  strobe: anyEntry(STAGE_PARTS.strobeEntry),
});

/**
 * Any Look of a name, which also sends heads to a stored position.
 */
export const anyLook = (name: string) => {
  const look = Arbitrary.map(PARTS, ({ fixture, group, isChangedByHand, rail, screen, strobe }) => {
    const named = namingGroup(
      fixture,
      {
        group,
      },
      ['id', 'index'],
    );

    return {
      fixtures: [
        named,
        {
          group,
          position: 'Centre',
        },
      ],
      isChangedByHand,
      name,
      rails: [rail],
      screens: [namingGroup(screen, {}, ['crossing', 'isResynced'])],
      strobes: [strobe],
    };
  });

  return Arbitrary.filter(look, Schema.is(Look));
};

/**
 * Any stored position of a name, with a spread of the pan for every group of the Rig.
 */
export const anyPosition = (name: string, groups: readonly string[]) => {
  const parts = Arbitrary.all({
    isChangedByHand: anyOf(Schema.Boolean),
    pan: anyOf(
      Schema.Int.check(
        Schema.isBetween({
          maximum: 90,
          minimum: -90,
        }),
      ),
    ),
  });

  const position = Arbitrary.map(parts, ({ isChangedByHand, pan }) => {
    return {
      entries: Array.map(groups, (group) => {
        return {
          group,
          parameters: {
            pan: {
              values: [pan, -pan],
            },
          },
        };
      }),
      isChangedByHand,
      name,
    };
  });

  return Arbitrary.filter(position, Schema.is(StoredPosition));
};
