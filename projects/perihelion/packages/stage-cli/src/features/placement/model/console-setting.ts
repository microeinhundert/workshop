import { Array, Predicate, Record, Result, Schema, SchemaGetter, SchemaTransformation, String, Tuple } from 'effect';

import { CaptureSettingRepeated } from '#src/features/placement/model/placement-failures.ts';
import { refusedAsForm } from '#src/shared/model/text-form.ts';

/**
 * A console variable a capture sets for its run alone, and the value it sets, as typed.
 */
const ConsoleSetting = Schema.Struct({
  name: Schema.String,
  value: Schema.String,
});

/**
 * A console variable a capture sets for its run alone.
 */
export type ConsoleSetting = typeof ConsoleSetting.Type;

/**
 * The console variables a capture may set, and their values: a variable of the renderer (`r.`), the scalability groups
 * (`sg.`), the effects (`fx.`), the frame's timing (`t.`) or the stage's own (`Perihelion.`), any case as the engine
 * reads names, set to a decimal number. No variable of these opens, moves or names a listener, and a number names no
 * host, so a capture's settings keep every listener on the loopback address (ADR 0037); a variable of the network, the
 * trace, Remote Control or the cache, and any text value, is refused.
 */
const SETTING = /^(?:r|sg|fx|t|perihelion)(?:\.\w+)+=-?\d+(?:\.\d+)?$/iu;

/**
 * A setting as `<name>=<value>` once it has the form {@link SETTING} allows,
 * read into its name and value at the first `=`, and written back the same way.
 */
const SettingTemplate = Schema.TemplateLiteralParser([Schema.String, '=', Schema.String]).pipe(
  Schema.decodeTo(ConsoleSetting, {
    decode: SchemaGetter.transform((parts) => {
      return {
        name: Tuple.get(parts, 0),
        value: Tuple.get(parts, 2),
      };
    }),
    encode: SchemaGetter.transform(({ name, value }) => {
      return Tuple.make(name, '=', value);
    }),
  }),
);

/**
 * A setting as a command line passes it, `<name>=<value>` (`r.Lumen.Reflections.Allow=0`), refused as a whole where it
 * is not of a console variable a capture may set or not set to a number.
 */
export const ConsoleSettingText = Schema.String.check(Schema.isPattern(SETTING)).pipe(
  Schema.decodeTo(SettingTemplate, SchemaTransformation.passthroughSupertype()),
  refusedAsForm('<name>=<number> for a console variable of r., sg., fx., t. or Perihelion., such as r.Lumen.Reflections.Allow=0'),
);

/**
 * The console variable the screen percentage a capture renders at sets.
 */
const SCREEN_PERCENTAGE = 'r.ScreenPercentage';

/**
 * The setting a screen percentage is: `r.ScreenPercentage` at it.
 */
export const screenPercentageSetting = (percentage: number): ConsoleSetting => {
  return {
    name: SCREEN_PERCENTAGE,
    value: `${percentage}`,
  };
};

/**
 * The switch that sets a console variable for one run, as a line of the `[ConsoleVariables]` section of the engine's
 * settings (`-ini:Engine:[ConsoleVariables]:<name>=<value>`), which the engine applies as it starts.
 */
export const settingSwitch = ({ name, value }: ConsoleSetting) => {
  return `-ini:Engine:[ConsoleVariables]:${name}=${value}`;
};

/**
 * A name as the engine compares them: in any case.
 */
const sameName = (setting: ConsoleSetting) => {
  return String.toLowerCase(setting.name);
};

/**
 * The settings of a capture once each variable has one value. Fails with `CaptureSettingRepeated`,
 * naming each variable set more than once (`--screen-percentage` sets `r.ScreenPercentage`), since
 * only one of its values would reach the run and the capture's record would name both.
 */
export const requireDistinctSettings = (settings: readonly ConsoleSetting[]): Result.Result<readonly ConsoleSetting[], CaptureSettingRepeated> => {
  const groups = Record.values(Array.groupBy(settings, sameName));

  const repeated = Array.filterMap(groups, (group) => {
    if (!Predicate.isTupleOfAtLeast(group, 2)) {
      return Result.failVoid;
    }

    return Result.succeed(Array.headNonEmpty(group).name);
  });

  if (Array.isReadonlyArrayNonEmpty(repeated)) {
    return Result.fail(
      CaptureSettingRepeated.make({
        message: `The capture sets ${Array.join(repeated, ', ')} more than once (--screen-percentage sets ${SCREEN_PERCENTAGE}): give each console variable one value.`,
      }),
    );
  }

  return Result.succeed(settings);
};
