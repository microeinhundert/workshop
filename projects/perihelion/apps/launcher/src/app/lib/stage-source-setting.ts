import { Array, Config, ConfigProvider, Effect, Option, Schema, String, Struct } from 'effect';

import { StageSource } from '#src/features/install/model/stage-source.ts';

/**
 * How many bytes an Ed25519 public key has.
 */
const KEY_BYTES = 32;

/**
 * The source of the Stage under the names of its two variables, by what follows `PERIHELION_STAGE_` in them. A key of
 * another length would only fail once a person opens the Launcher, as a signature that is wrong.
 */
const StageSourceVariables = Schema.Struct({
  KEY: StageSource.fields.publicKey.check(
    Schema.makeFilter(({ length }) => {
      return length === KEY_BYTES || 'an Ed25519 public key, as create-key prints it';
    }),
  ),
  RELEASES: StageSource.fields.list,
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
 * Where the Stage is downloaded from: `PERIHELION_STAGE_RELEASES` and `PERIHELION_STAGE_KEY`, none where neither is
 * set. One of them alone, or one that cannot be read, fails.
 */
const stageSourceSetting = isUnset.pipe(
  Config.flatMap((isNone): Config.Config<Option.Option<StageSource>> => {
    if (isNone) {
      return Config.succeed(Option.none());
    }

    return Config.map(Config.schema(StageSourceVariables), ({ KEY, RELEASES }) => {
      return Option.some({
        list: RELEASES,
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
 * The setting as a build carries it: the variables it was made with, by their whole names, empty where it was made
 * without them.
 */
type BuiltStageSource = { readonly [Name in string]: string };

/**
 * Reads the setting from the environment of a build, to be written into it. A setting that is half there or cannot be
 * read stops the build.
 */
export const stageSourceOfBuild = Effect.gen(function* () {
  const setting = yield* stageSourceSetting;

  if (Option.isNone(setting)) {
    return {};
  }

  const { KEY, RELEASES } = yield* encodeVariables({
    KEY: setting.value.publicKey,
    RELEASES: setting.value.list,
  });

  return {
    PERIHELION_STAGE_KEY: KEY,
    PERIHELION_STAGE_RELEASES: RELEASES,
  };
});

/**
 * Reads the setting as the Launcher starts: what its build carries, which the environment may replace only in a
 * Launcher that is not packaged, so nobody points an installed one at another source. It replaces the setting as a
 * whole: an address with another source's key would only fail later, as a signature that is wrong.
 */
export const stageSourceOfLauncher = Effect.fn('stageSourceOfLauncher')(function* (built: BuiltStageSource, isPackaged: boolean) {
  const carried = stageSourceSetting.parse(ConfigProvider.fromEnvRecord(built));

  if (isPackaged) {
    return yield* carried;
  }

  const given = yield* stageSourceSetting;

  if (Option.isSome(given)) {
    return given;
  }

  return yield* carried;
});
