import { Data, Duration, Function, Match, Option, pipe, Predicate, Schema } from 'effect';

import { DEFAULT_STACKS } from '#src/features/project/model/default-stacks.ts';
import type { Stacks } from '#src/features/project/model/stacks.ts';
import type { ExternalExecutable } from '#src/shared/model/protocol-message.ts';

/**
 * How a repository is named when it is looked up in the catalog: `origin-basename` (the default, the last segment of
 * the `origin` remote's URL without `.git`, else the root folder's name), `dirname` (the root folder's name),
 * `remote-url` (the `origin` URL itself, else the root folder's name) or `{explicit: <name>}`.
 */
const ProjectIdentitySchema = Schema.Union([
  Schema.Literals(['dirname', 'origin-basename', 'remote-url']),
  Schema.Struct({
    explicit: Schema.NonEmptyString.annotate({
      description: 'The name the repository is looked up by in the catalog, whatever its remote or folder is called.',
      examples: ['shop'],
    }),
  }),
]).annotate({
  description:
    "How a repository is named when looked up in the catalog: `origin-basename` (the last segment of the `origin` remote's URL without `.git`, else the root folder's name), `dirname` (the root folder's name), `remote-url` (the `origin` URL itself, else the root folder's name) or `{ explicit }`, a name. `origin-basename` when absent.",
});

/**
 * How a repository is named in the catalog.
 */
export type ProjectIdentity = typeof ProjectIdentitySchema.Type;

/**
 * Where the projects come from: a static map in the configuration (`catalog`), a JSON file holding the same map
 * (`file`, relative to the configuration that names it), or a command (`command`, an executable relative to the
 * configuration, speaking the kit's executable protocol) that answers `resolve_project` with the resolved project.
 */
const ProjectSourceConfigSchema = Schema.Union([
  Schema.Struct({
    catalog: Schema.Json.annotate({
      description: 'A static map of the projects, written in the configuration.',
    }),
  }),
  Schema.Struct({
    file: Schema.NonEmptyString.annotate({
      description: 'A JSON file holding the same map as `catalog`, its path relative to the configuration that names it.',
      examples: ['./projects.json'],
    }),
  }),
  Schema.Struct({
    command: Schema.NonEmptyString.annotate({
      description: "An executable, relative to the configuration, that speaks the kit's executable protocol and answers `resolve_project` with the resolved project.",
      examples: ['./resolve-project.mjs'],
    }),
    timeoutMillis: Schema.Int.check(Schema.isGreaterThan(0))
      .annotate({
        description: 'How many milliseconds one call of the command may take; 5 seconds when absent.',
        examples: [5000],
      })
      .pipe(Schema.optionalKey),
  }),
]).annotate({
  description: 'Where the projects come from: a static map in the configuration (`catalog`), a JSON file holding the same map (`file`), or a command (`command`) that resolves a project.',
});

/**
 * A configuration's `projects`: its `source`, and the `identity` a repository is looked up by.
 */
export const ProjectsConfigSchema = Schema.Struct({
  identity: ProjectIdentitySchema.pipe(Schema.optionalKey),
  source: ProjectSourceConfigSchema,
});

/**
 * A configuration's `projects` as it is decoded.
 */
type ProjectsConfig = typeof ProjectsConfigSchema.Type;

/**
 * A project source with its paths made absolute: a static catalog, a JSON file, or a command.
 */
export type ProjectSource = Data.TaggedEnum<{
  readonly Catalog: {
    readonly catalog: Schema.Json;
    readonly label: string;
  };
  readonly Command: {
    readonly external: ExternalExecutable;
  };
  readonly File: {
    readonly path: string;
  };
}>;

/**
 * Builds and matches project sources.
 */
export const ProjectSource = Data.taggedEnum<ProjectSource>();

/**
 * What resolves a repository's project and finds its stacks: where the projects come from (none: every repository is
 * unlisted), how a repository is named, and the stacks.
 */
export interface ProjectSettings {
  readonly identity: ProjectIdentity;
  readonly source: Option.Option<ProjectSource>;
  readonly stacks: Stacks;
}

/**
 * The settings of a configuration without `projects` and `stacks`: no catalog, names from `origin`, the default stacks.
 */
export const DEFAULT_PROJECT_SETTINGS: ProjectSettings = {
  identity: 'origin-basename',
  source: Option.none(),
  stacks: DEFAULT_STACKS,
};

/**
 * How long a project source command may take by default.
 */
const DEFAULT_COMMAND_TIMEOUT = Duration.seconds(5);

/**
 * The configuration file a project source is named in, and a function that makes a path in it absolute.
 */
interface SettingsOrigin {
  readonly configFile: string;
  readonly resolvePath: (path: string) => string;
}

/**
 * A configuration's `projects.source` that names a command.
 */
type CommandSourceConfig = Extract<
  ProjectsConfig['source'],
  {
    readonly command: string;
  }
>;

/**
 * The pattern of a `projects.source` that names a command.
 */
const COMMAND_SOURCE = {
  command: Predicate.isString,
};

/**
 * The source of a project source command, its executable made absolute against the configuration's folder.
 */
const commandSource = (written: CommandSourceConfig, origin: SettingsOrigin) => {
  return ProjectSource.Command({
    external: {
      executable: origin.resolvePath(written.command),
      timeout: pipe(Option.fromUndefinedOr(written.timeoutMillis), Option.map(Duration.millis), Option.getOrElse(Function.constant(DEFAULT_COMMAND_TIMEOUT))),
    },
  });
};

/**
 * The source a configuration's `projects.source` names, its paths made absolute against the configuration's folder.
 */
const sourceOf = (config: ProjectsConfig['source'], origin: SettingsOrigin): ProjectSource => {
  return Match.value(config).pipe(
    Match.when(
      {
        catalog: Predicate.isNotUndefined,
      },
      (written) => {
        return ProjectSource.Catalog({
          catalog: written.catalog,
          label: `the catalog in ${origin.configFile}`,
        });
      },
    ),
    Match.when(
      {
        file: Predicate.isString,
      },
      (written) => {
        return ProjectSource.File({
          path: origin.resolvePath(written.file),
        });
      },
    ),
    Match.when(COMMAND_SOURCE, (written) => {
      return commandSource(written, origin);
    }),
    Match.exhaustive,
  );
};

/**
 * A configuration file's `projects` with its source's paths made absolute against that file's folder.
 */
export interface ProjectLookup {
  readonly identity: ProjectIdentity;
  readonly source: ProjectSource;
}

/**
 * The lookup a configuration file's `projects` describes, its paths made absolute against that file's folder.
 */
export const projectLookup = (config: ProjectsConfig, origin: SettingsOrigin): ProjectLookup => {
  return {
    identity: config.identity ?? DEFAULT_PROJECT_SETTINGS.identity,
    source: sourceOf(config.source, origin),
  };
};

/**
 * The project settings of a configuration's lookup and stacks, where it gives them, with the defaults for the rest.
 */
export const projectSettings = (lookup: Option.Option<ProjectLookup>, stacks: Option.Option<Stacks>): ProjectSettings => {
  return {
    identity: Option.match(lookup, {
      onNone: Function.constant(DEFAULT_PROJECT_SETTINGS.identity),
      onSome: (found) => {
        return found.identity;
      },
    }),
    source: Option.map(lookup, (found) => {
      return found.source;
    }),
    stacks: Option.getOrElse(stacks, Function.constant(DEFAULT_STACKS)),
  };
};
