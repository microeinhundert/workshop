import { Array, Function, Schema, SchemaTransformation, String } from 'effect';

import { type ConsoleSetting, ConsoleSettingText } from '#src/features/placement/model/console-setting.ts';
import { refusedAsForm } from '#src/shared/model/text-form.ts';

/**
 * The word for the variant that sets nothing: the stage as the run began.
 */
const BASE = 'base';

/**
 * The settings of the variant that sets nothing.
 */
const NONE: readonly [] = [];

/**
 * The settings of a variant as a command line passes them, joined by commas.
 */
const SettingList = Schema.String.pipe(
  Schema.decodeTo(
    Schema.Array(ConsoleSettingText),
    SchemaTransformation.transform({
      decode: (text): readonly string[] => {
        return String.split(text, ',');
      },
      encode: (settings) => {
        return Array.join(settings, ',');
      },
    }),
  ),
);

/**
 * The word `base`, as the settings of a variant that has none.
 */
const NoSettings = Schema.Literal(BASE).pipe(
  Schema.decodeTo(
    Schema.Tuple([]),
    SchemaTransformation.transform({
      decode: Function.constant(NONE),
      encode: Function.constant(BASE),
    }),
  ),
);

/**
 * A variant of a bench as a command line passes it: `base`, or the console variables it
 * sets, each to a number, joined by commas (`r.MegaLights.Allowed=0,Perihelion.Air.Haze=0`),
 * refused as a whole where a variable is not one a capture may set.
 */
export const BenchVariantText = Schema.Union([NoSettings, SettingList]).pipe(refusedAsForm('base, or <name>=<number>[,<name>=<number>…] for console variables of r., sg., fx., t. or Perihelion., such as r.MegaLights.Allowed=0,Perihelion.Air.Haze=0'));

/**
 * A variant of a bench: the console variables it sets, none for the stage as the run began.
 */
export type BenchVariant = readonly ConsoleSetting[];

/**
 * A variant as its command line names it.
 */
export const variantText = (variant: BenchVariant) => {
  if (Array.isReadonlyArrayEmpty(variant)) {
    return BASE;
  }

  return Array.join(
    Array.map(variant, ({ name, value }) => {
      return `${name}=${value}`;
    }),
    ',',
  );
};

/**
 * The console commands of a variant as `Perihelion.Alternate` takes them, joined by `&`: for one that sets nothing the
 * `&` alone, since the command passes over a variant without a character.
 */
const commandsOf = (variant: BenchVariant) => {
  if (Array.isReadonlyArrayEmpty(variant)) {
    return '&';
  }

  return Array.join(
    Array.map(variant, ({ name, value }) => {
      return `${name} ${value}`;
    }),
    ' & ',
  );
};

/**
 * What a bench measures: the variants, the seconds each runs in a round, how many rounds, and the name of the profile.
 */
export interface BenchRequest {
  readonly name: string;
  readonly rounds: number;
  readonly seconds: number;
  readonly variants: readonly BenchVariant[];
}

/**
 * The file name of a bench's profile.
 */
export const profileFile = (name: string) => {
  return `${name}.csv`;
};

/**
 * How many rounds a bench runs before those it measures: the game starts in the first, whose frames of hundreds of
 * milliseconds without a GPU time would all fall on the first variant.
 */
const WARM_UP_ROUNDS = 1;

/**
 * The console commands of a bench's run: they name its profile, start it, and alternate the variants, one round to warm
 * up and then those asked for, which stops the profile and quits after the last round.
 */
export const benchCommands = ({ name, rounds, seconds, variants }: BenchRequest): readonly string[] => {
  return [`csvprofile STARTFILE=${profileFile(name)}`, 'csvprofile start', `Perihelion.Alternate ${seconds} ${WARM_UP_ROUNDS + rounds} ${Array.join(Array.map(variants, commandsOf), ' | ')}`];
};
