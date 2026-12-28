import { VersionSource } from '@microeinhundert/updates';
import { Array, Config, Effect, Function, Option, Schema, SchemaTransformation, String, Struct } from 'effect';

import { type BuiltVariables, settingOfLauncher } from '#src/app/lib/built-setting.ts';
import { VariablesRetired } from '#src/app/lib/version-sources-failures.ts';

/**
 * Where a Launcher downloads from: the Stage, and the newer Versions of itself.
 */
interface VersionSources {
  readonly launcher: VersionSource;
  readonly stage: VersionSource;
}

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
 * The sources under the names of their variables. The keys are the ones every Version list is signed with, whatever
 * product it is of; each address is that of the list of one product, so the two are never the same.
 */
const SourceVariables = Schema.Struct({
  PERIHELION_LAUNCHER_VERSIONS: VersionSource.fields.list,
  PERIHELION_STAGE_VERSIONS: VersionSource.fields.list,
  PERIHELION_VERSION_KEYS: KeysText,
}).check(
  Schema.makeFilter(({ PERIHELION_LAUNCHER_VERSIONS, PERIHELION_STAGE_VERSIONS }) => {
    return PERIHELION_LAUNCHER_VERSIONS.href !== PERIHELION_STAGE_VERSIONS.href || 'a list for the Launcher and another one for the Stage';
  }),
);

/**
 * The text of a variable, empty where it is not set. None of them is a secret: the keys are the public ones.
 */
const textOf = (name: string) => {
  return Config.withDefault(Config.String(name), '');
};

/**
 * The names of the variables, in the order of the alphabet.
 */
const VARIABLES = Struct.keys(SourceVariables.fields);

/**
 * The variables that held the Stage's address and its one key before the list held several Versions.
 */
const RETIRED_VARIABLES = ['PERIHELION_STAGE_KEY', 'PERIHELION_STAGE_RELEASES'];

/**
 * Whether none of the variables is set. An empty one counts as not set, as a CI writes a variable that has no value.
 */
const isUnset = Config.map(Config.all(Array.map(VARIABLES, textOf)), Array.every(String.isEmpty));

/**
 * Fails where a variable is set that is no longer read, also beside the ones that took its place: whoever set it takes
 * it for what the build carries.
 */
const refuseRetired = Effect.gen(function* () {
  const set = yield* Effect.filter(
    RETIRED_VARIABLES,
    (name) => {
      return Effect.map(textOf(name), String.isNonEmpty);
    },
    {
      concurrency: 1,
    },
  );

  if (Array.isReadonlyArrayNonEmpty(set)) {
    return yield* VariablesRetired.make({
      message: `No longer read: ${Array.join(set, ', ')}. Unset it, and set ${Array.join(VARIABLES, ', ')} instead, all of them, as the README says under Settings.`,
    });
  }
});

/**
 * Where the Launcher downloads from: `PERIHELION_LAUNCHER_VERSIONS`, `PERIHELION_STAGE_VERSIONS` and
 * `PERIHELION_VERSION_KEYS`, none where none of them is set. A setting that is there in part, or that cannot be read,
 * fails: a Launcher that went out with the Stage's address alone would never hear of a newer one.
 */
const versionSourcesSetting = isUnset.pipe(
  Config.flatMap((isNone): Config.Config<Option.Option<VersionSources>> => {
    if (isNone) {
      return Config.succeed(Option.none());
    }

    return Config.map(Config.schema(SourceVariables), ({ PERIHELION_LAUNCHER_VERSIONS, PERIHELION_STAGE_VERSIONS, PERIHELION_VERSION_KEYS }) => {
      return Option.some({
        launcher: {
          list: PERIHELION_LAUNCHER_VERSIONS,
          publicKeys: PERIHELION_VERSION_KEYS,
        },
        stage: {
          list: PERIHELION_STAGE_VERSIONS,
          publicKeys: PERIHELION_VERSION_KEYS,
        },
      });
    });
  }),
);

/**
 * Writes the setting as the texts it was read from.
 */
const encodeVariables = Schema.encodeEffect(SourceVariables);

/**
 * Reads the setting from the environment of a build, to be written into it. A setting that is there in part, cannot be
 * read or goes by the names it had before stops the build.
 */
export const versionSourcesOfBuild: Effect.Effect<BuiltVariables, Config.ConfigError | Schema.SchemaError | VariablesRetired> = Effect.flatMap(
  Effect.andThen(refuseRetired, versionSourcesSetting),
  Option.match({
    onNone: Function.constant(Effect.succeed({})),
    onSome: ({ launcher, stage }) => {
      return encodeVariables({
        PERIHELION_LAUNCHER_VERSIONS: launcher.list,
        PERIHELION_STAGE_VERSIONS: stage.list,
        PERIHELION_VERSION_KEYS: stage.publicKeys,
      });
    },
  }),
);

/**
 * Reads the setting as the Launcher starts, from its build or, where it is not packaged, from the environment. It is
 * replaced as a whole: an address with another source's keys would only fail later, as a signature that is wrong.
 */
export const versionSourcesOfLauncher = (built: BuiltVariables, isPackaged: boolean) => {
  return settingOfLauncher(versionSourcesSetting, built, isPackaged);
};
