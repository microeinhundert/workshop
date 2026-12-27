import { Array, Config, Effect, Option, Schema, String, Struct } from 'effect';

import { type BuiltVariables, settingOfLauncher } from '#src/app/lib/built-setting.ts';
import { VersionSource } from '#src/features/install/model/version-source.ts';

/**
 * How many bytes an Ed25519 public key has.
 */
const KEY_BYTES = 32;

/**
 * The source of the Stage under the names of its two variables, by what follows `PERIHELION_STAGE_` in them. A key of
 * another length would only fail once a person opens the Launcher, as a signature that is wrong.
 */
const StageSourceVariables = Schema.Struct({
  KEY: VersionSource.fields.publicKey.check(
    Schema.makeFilter(({ length }) => {
      return length === KEY_BYTES || 'an Ed25519 public key, as create-key prints it';
    }),
  ),
  VERSIONS: VersionSource.fields.list,
});

/**
 * The text of a variable, empty where it is not set. None of them is a secret: the key is the public one.
 */
const textOf = (name: string) => {
  return Config.withDefault(Config.String(name), '');
};

/**
 * Whether neither variable is set. An empty one counts as not set, as a CI writes a variable that has no value.
 */
const isUnset = Config.map(Config.all(Array.map(Struct.keys(StageSourceVariables.fields), textOf)), Array.every(String.isEmpty));

/**
 * Where the Stage is downloaded from: `PERIHELION_STAGE_VERSIONS` and `PERIHELION_STAGE_KEY`, none where neither is
 * set. One of them alone, or one that cannot be read, fails.
 */
const stageSourceSetting = isUnset.pipe(
  Config.flatMap((isNone): Config.Config<Option.Option<VersionSource>> => {
    if (isNone) {
      return Config.succeed(Option.none());
    }

    return Config.map(Config.schema(StageSourceVariables), ({ KEY, VERSIONS }) => {
      return Option.some({
        list: VERSIONS,
        publicKey: KEY,
      });
    });
  }),
  Config.nested('STAGE'),
  Config.nested('PERIHELION'),
);

/**
 * Writes the setting as the texts it was read from.
 */
const encodeVariables = Schema.encodeEffect(StageSourceVariables);

/**
 * Reads the setting from the environment of a build, to be written into it. A setting that is half there or cannot be
 * read stops the build.
 */
export const stageSourceOfBuild = Effect.gen(function* () {
  const setting = yield* stageSourceSetting;

  if (Option.isNone(setting)) {
    return {};
  }

  const { KEY, VERSIONS } = yield* encodeVariables({
    KEY: setting.value.publicKey,
    VERSIONS: setting.value.list,
  });

  return {
    PERIHELION_STAGE_KEY: KEY,
    PERIHELION_STAGE_VERSIONS: VERSIONS,
  };
});

/**
 * Reads the setting as the Launcher starts, from its build or, where it is not packaged, from the environment. It is
 * replaced as a whole: an address with another source's key would only fail later, as a signature that is wrong.
 */
export const stageSourceOfLauncher = (built: BuiltVariables, isPackaged: boolean) => {
  return settingOfLauncher(stageSourceSetting, built, isPackaged);
};
