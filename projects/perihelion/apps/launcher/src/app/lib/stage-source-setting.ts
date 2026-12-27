import { Config, ConfigProvider, Effect, Option, Schema } from 'effect';

import { StageSource } from '#src/features/install/model/stage-source.ts';

/**
 * The source of the Stage under the names of its two variables, by what follows `PERIHELION_STAGE_` in them.
 */
const StageSourceVariables = StageSource.pipe(
  Schema.encodeKeys({
    list: 'RELEASES',
    publicKey: 'KEY',
  }),
);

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

  const { KEY, RELEASES } = yield* encodeVariables(setting.value);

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
