import { type ConfigFile, invalidConfig, undecodableOptions } from '@microeinhundert/kit-foundation';
import { Effect, Function, Option } from 'effect';

import { type ConfigEntry, isPolicyEntry } from '#src/features/config/model/harness-config.ts';
import { HARNESS_KIT_TOOL } from '#src/features/config/model/harness-kit-tool.ts';
import type { PolicyConstructor } from '#src/features/config/model/policy-constructor.ts';

/**
 * The extended configuration's entry and the local entry that overrides it, and the file that declares the extended
 * one, when known.
 */
export interface OptionsPair {
  readonly central: ConfigEntry;
  readonly centralFile: Option.Option<string>;
  readonly local: ConfigEntry;
}

/**
 * Nothing when the options of the extended entry decode; the configuration's failure naming the extended file that
 * writes the entry otherwise, so the comparison with its override blames the side whose options failed.
 */
const requireCentralDecodable = (constructor: PolicyConstructor, file: ConfigFile, pair: OptionsPair) => {
  const { central, centralFile } = pair;

  return Effect.fromResult(constructor.requireOptions(isPolicyEntry(central) ? (central.options ?? {}) : {})).pipe(
    Effect.mapError((error) => {
      return invalidConfig(
        HARNESS_KIT_TOOL,
        {
          files: file.files,
          path: Option.getOrElse(centralFile, Function.constant(file.path)),
        },
        undecodableOptions(central.id, error),
      );
    }),
  );
};

/**
 * The ways the options of a local entry loosen those of the extended entry it overrides, once the options of the
 * extended one decode (a failure of theirs blames the extended file; one of the local options blames the local file).
 */
export const optionLoosenings = Effect.fnUntraced(function* (constructor: PolicyConstructor, file: ConfigFile, pair: OptionsPair) {
  yield* requireCentralDecodable(constructor, file, pair);
  const { central, local } = pair;
  const [centralOptions, localOptions] = [isPolicyEntry(central) ? central.options : undefined, isPolicyEntry(local) ? local.options : undefined];

  return yield* Effect.fromResult(constructor.requireLoosenings(centralOptions ?? {}, localOptions ?? {})).pipe(
    Effect.mapError((error) => {
      return invalidConfig(HARNESS_KIT_TOOL, file, undecodableOptions(central.id, error));
    }),
  );
});
