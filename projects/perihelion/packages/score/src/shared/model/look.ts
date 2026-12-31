import { DESK_NAME_FORM, FIXTURE_COUNT, PANEL_COUNT } from '@microeinhundert/perihelion-remote-control';
import { Array, Schema, Struct } from 'effect';

import { useRefusals } from '#src/shared/model/clip-checks.ts';
import { entriesOf } from '#src/shared/model/clip-entries.ts';
import { headEntryOf, headRefusals } from '#src/shared/model/head-entry.ts';
import { refusedBy } from '#src/shared/model/refusal.ts';
import type { ScoreParts } from '#src/shared/model/score-parts.ts';
import { STAGE_PARTS } from '#src/shared/model/stage-parts.ts';
import { LookName } from '#src/shared/model/stored-names.ts';

/**
 * The entries of a Look for one part of the Stage, which it may leave free.
 */
const setOf = <Entry extends Schema.Json>(entry: Schema.Codec<Entry, unknown>, description: string, most?: number) => {
  return entriesOf(entry, most)
    .annotate({
      description,
    })
    .pipe(Schema.optionalKey);
};

/**
 * The parts of the Stage that a Look may set, each with its entries.
 */
const setFields = (parts: ScoreParts) => {
  return {
    fixtures: setOf(headEntryOf(parts), 'What its heads show, applied in order. Each entry names its group.', FIXTURE_COUNT),
    flown: setOf(parts.flownEntry, 'Where the Flown battens hang.'),
    lasers: setOf(parts.laserEntry, 'What the laser projectors show.'),
    pixelLines: setOf(parts.pixelLineEntry, 'What the Pixel lines show.'),
    rails: setOf(parts.railEntry, 'Where the Rails hang.'),
    screens: setOf(parts.screenUse, 'The pictures on the LED panels. The Clip that plays the Look says how they come in.', PANEL_COUNT),
    strobes: setOf(parts.strobeEntry, 'What the Strobes show.'),
  };
};

/**
 * The names of the fields of a Look. A list has the name that the kind of a Lane has.
 */
const LOOK_NAMES = {
  fixtures: 'Fixtures',
  flown: 'Flown',
  isChangedByHand: 'bIsChangedByHand',
  lasers: 'Lasers',
  name: 'Name',
  pixelLines: 'PixelLines',
  rails: 'Rails',
  screens: 'Screens',
  strobes: 'Strobes',
} as const satisfies { readonly [Key in 'fixtures' | 'flown' | 'isChangedByHand' | 'lasers' | 'name' | 'pixelLines' | 'rails' | 'screens' | 'strobes']: string };

/**
 * What a Look has beside what it sets.
 */
interface Kept {
  readonly isChangedByHand: boolean;
  readonly name: LookName;
}

/**
 * Whether a Look sets a part of the Stage, or that it does not.
 */
const setRefusal = (look: Kept) => {
  const said = Array.difference(Struct.keys(look), ['isChangedByHand', 'name']);

  return (
    Array.isReadonlyArrayNonEmpty(said) ||
    refusedBy('look-is-set', {
      issue: 'the Look sets nothing of the Stage',
      path: ['name'],
    })
  );
};

/**
 * What some or all of the Stage shows, under a name. It has no field for another Look, so none holds itself.
 */
export const lookOf = (parts: ScoreParts) => {
  return Schema.Struct({
    ...setFields(parts),
    isChangedByHand: Schema.Boolean.annotate({
      description: 'Whether a person changed it. A program that writes Scores leaves such a Look as it is, and what it names.',
    }),
    name: LookName.annotate({
      description: `The name. ${DESK_NAME_FORM}`,
    }),
  })
    .check(
      Schema.makeFilter(setRefusal),
      Schema.makeFilter(({ fixtures = [] }) => {
        return headRefusals(fixtures, ['fixtures']);
      }),
      Schema.makeFilter(({ screens = [] }) => {
        return useRefusals(screens, 'screens');
      }),
    )
    .pipe(Schema.encodeKeys(LOOK_NAMES));
};

/**
 * What some or all of the Stage shows, under a name.
 */
export const Look = lookOf(STAGE_PARTS);

/**
 * What some or all of the Stage shows, under a name.
 */
export type Look = typeof Look.Type;

/**
 * What a reaction to the music finds in a Look: all it sets but its trusses, which answer nothing.
 */
export const answeringEntries = ({ fixtures = [], lasers = [], pixelLines = [], screens = [], strobes = [] }: Look): Schema.JsonArray => {
  return [...fixtures, ...lasers, ...pixelLines, ...screens, ...strobes];
};
