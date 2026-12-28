import { VersionSource } from '@microeinhundert/updates';
import { Array, Config, Effect, Function, Option, Schema, SchemaTransformation, String, Struct } from 'effect';

import { type BuiltVariables, settingOfLauncher } from '#src/app/lib/built-setting.ts';

/**
 * The public keys as the text of a variable, apart by commas.
 */
const KeysText = Schema.String.pipe(
  Schema.decodeTo(
    Schema.Array(Schema.String),
    SchemaTransformation.transform({
      decode: (text): readonly string[] => {
        return String.split(text, ',');
      },
      encode: Array.join(','),
    }),
  ),
  Schema.decodeTo(VersionSource.fields.publicKeys),
);

/**
 * The source of the Stage under the names of its two variables. The keys are the ones every Version list is signed
 * with, whatever product it is of; the address is the Stage's list's.
 */
const StageSourceVariables = Schema.Struct({
  PERIHELION_STAGE_VERSIONS: VersionSource.fields.list,
  PERIHELION_VERSION_KEYS: KeysText,
});

/**
 * The text of a variable, empty where it is not set. None of them is a secret: the keys are the public ones.
 */
const textOf = (name: string) => {
  return Config.withDefault(Config.String(name), '');
};

/**
 * Whether neither variable is set. An empty one counts as not set, as a CI writes a variable that has no value.
 */
const isUnset = Config.map(Config.all(Array.map(Struct.keys(StageSourceVariables.fields), textOf)), Array.every(String.isEmpty));

/**
 * Where the Stage is downloaded from: `PERIHELION_STAGE_VERSIONS` and `PERIHELION_VERSION_KEYS`, none where neither is
 * set. One of them alone, or one that cannot be read, fails.
 */
const stageSourceSetting = isUnset.pipe(
  Config.flatMap((isNone): Config.Config<Option.Option<VersionSource>> => {
    if (isNone) {
      return Config.succeed(Option.none());
    }

    return Config.map(Config.schema(StageSourceVariables), ({ PERIHELION_STAGE_VERSIONS, PERIHELION_VERSION_KEYS }) => {
      return Option.some({
        list: PERIHELION_STAGE_VERSIONS,
        publicKeys: PERIHELION_VERSION_KEYS,
      });
    });
  }),
);

/**
 * Writes the setting as the texts it was read from.
 */
const encodeVariables = Schema.encodeEffect(StageSourceVariables);

/**
 * Reads the setting from the environment of a build, to be written into it. A setting that is half there or cannot be
 * read stops the build.
 */
export const stageSourceOfBuild: Effect.Effect<BuiltVariables, Config.ConfigError | Schema.SchemaError> = Effect.flatMap(
  stageSourceSetting,
  Option.match({
    onNone: Function.constant(Effect.succeed({})),
    onSome: ({ list, publicKeys }) => {
      return encodeVariables({
        PERIHELION_STAGE_VERSIONS: list,
        PERIHELION_VERSION_KEYS: publicKeys,
      });
    },
  }),
);

/**
 * Reads the setting as the Launcher starts, from its build or, where it is not packaged, from the environment. It is
 * replaced as a whole: an address with another source's keys would only fail later, as a signature that is wrong.
 */
export const stageSourceOfLauncher = (built: BuiltVariables, isPackaged: boolean) => {
  return settingOfLauncher(stageSourceSetting, built, isPackaged);
};
