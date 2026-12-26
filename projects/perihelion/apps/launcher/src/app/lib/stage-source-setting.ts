import { Config, ConfigProvider, Effect, Option, Schema } from 'effect';

/**
 * The two variables of the setting, by what follows `PERIHELION_STAGE_` in their names.
 */
const StageSourceVariables = Schema.Struct({
  /**
   * The Ed25519 public key that has to have signed the list, in Base64.
   */
  KEY: Schema.Uint8ArrayFromBase64,
  /**
   * The address of the signed list of versions.
   */
  RELEASES: Schema.URLFromString,
});

/**
 * Where the Stage is downloaded from: `PERIHELION_STAGE_RELEASES` and `PERIHELION_STAGE_KEY`, none where neither is
 * set. One of them alone, or one that cannot be read, fails.
 */
const stageSourceSetting = Config.option(Config.schema(StageSourceVariables, ['PERIHELION', 'STAGE']));

/**
 * Writes the setting as the texts it was read from.
 */
const encodeVariables = Schema.encodeEffect(StageSourceVariables);

/**
 * The setting as a build carries it: the variables it was made with, by their whole names, empty where it was made
 * without them.
 */
export type BuiltStageSource = { readonly [Name in string]: string };

/**
 * Where the Stage is downloaded from: the address of the signed list of versions, and the key that has to have signed
 * it.
 */
export interface StageSourceSetting {
  readonly list: URL;
  readonly publicKey: Uint8Array;
}

/**
 * Reads the setting from the environment of a build, to be written into it. A setting that is half there or cannot be
 * read stops the build.
 */
export const stageSourceOfBuild = Effect.gen(function* () {
  const setting = yield* stageSourceSetting;

  if (Option.isNone(setting)) {
    return {};
  }

  const { KEY, RELEASES } = yield* encodeVariables(setting.value);

  return {
    PERIHELION_STAGE_KEY: KEY,
    PERIHELION_STAGE_RELEASES: RELEASES,
  };
});

/**
 * Reads the setting as the Launcher starts: what its build carries, which the environment may replace only in a
 * Launcher that is not packaged, so nobody points an installed one at another source.
 */
export const stageSourceOfLauncher = Effect.fn('stageSourceOfLauncher')(function* (built: BuiltStageSource, isPackaged: boolean) {
  const carried = ConfigProvider.fromEnvRecord(built);
  const configProvider = yield* ConfigProvider.ConfigProvider;
  const provider = isPackaged ? carried : ConfigProvider.orElse(configProvider, carried);
  const setting = yield* stageSourceSetting.parse(provider);

  return Option.map(setting, ({ KEY, RELEASES }): StageSourceSetting => {
    return {
      list: RELEASES,
      publicKey: KEY,
    };
  });
});
