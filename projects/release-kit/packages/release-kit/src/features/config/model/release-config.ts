// @public-surface: part of release-kit's public surface, so a change here updates its docs in the same change.

import { Array, Option, pipe, Predicate, Record, Result, Schema, Tuple } from 'effect';

import { ReleaseFileSchema } from '#src/features/config/model/release-files.ts';
import { declinedBy } from '#src/features/kinds/model/target-kind.ts';

/**
 * A name that becomes part of branch names, GitHub environments and
 * dist-tags: lowercase words and digits joined by single hyphens.
 */
const KEBAB_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

/**
 * The name of a Project, which names its release pull request's branch
 * (`changeset-release/<name>`), its Deployment environments (`<name>/<lane>`) and its summaries.
 */
const ProjectNameSchema = Schema.String.check(Schema.isPattern(KEBAB_NAME)).annotate({
  description: "The Project's name, kebab-case; it names the release pull request's branch and the Deployment environments (`<name>/<lane>`).",
  examples: ['widgets'],
});

/**
 * The name of a lane, as `lanes` declares it and a target's `lanes`, `distTags` or a lane's `after` names it.
 */
export const LaneNameSchema = Schema.String.check(Schema.isPattern(KEBAB_NAME)).annotate({
  description: "A lane's name, kebab-case.",
  examples: ['prod', 'next', 'staging'],
});

/**
 * The lane sources that are one word: versioned releases, a snapshot per pull request, or manual runs only.
 */
const LaneSourceKindSchema = Schema.Literals(['dispatch', 'pull_request', 'release']);

/**
 * A one-word lane source.
 */
export type LaneSourceKind = typeof LaneSourceKindSchema.Type;

/**
 * What starts releases into a lane: versioned releases (`release`), snapshots of pushes to branches (`push`), a
 * snapshot per pull request (`pull_request`) or manual runs only (`dispatch`).
 */
const LaneSourceSchema = Schema.Union([
  LaneSourceKindSchema,
  Schema.Struct({
    push: Schema.Struct({
      branches: Schema.NonEmptyArray(Schema.NonEmptyString),
    }),
  }),
]).annotate({
  description: 'The one lane source: `release`, `{ push: { branches } }`, `pull_request` or `dispatch`.',
});

/**
 * A lane source.
 */
export type LaneSource = typeof LaneSourceSchema.Type;

/**
 * A lane as the configuration declares it:
 *
 * - `approval`: whether a deployment to the lane waits for a person's sign-off.
 * - `source`: the one lane source.
 * - `after`: for a `release` lane, the `release` lane a release must have been current on before it is promoted here.
 * - `verify`: for a `push` or `pull_request` lane, run the verify workflow before its snapshots too.
 * - `instance`: for a `pull_request` lane, the lane instance's name, `{number}` standing for the pull request's.
 */
const LaneSchema = Schema.Struct({
  after: LaneNameSchema.annotate({
    description: 'For a `release` lane: the `release` lane a release must have been current on before it is promoted here.',
  }).pipe(Schema.optionalKey),
  approval: Schema.Boolean.annotate({
    description: "Whether a deployment to the lane waits for a person's sign-off.",
  }),
  instance: Schema.String.check(Schema.isPattern(/\{number\}/u))
    .annotate({
      description: "The lane instance's name for a pull request, holding `{number}`; `pr-{number}` when absent.",
      examples: ['pr-{number}'],
    })
    .pipe(Schema.optionalKey),
  source: LaneSourceSchema,
  verify: Schema.Literal(true)
    .annotate({
      description: 'For a `push` or `pull_request` lane: run the verify workflow before its snapshots too.',
    })
    .pipe(Schema.optionalKey),
});

/**
 * A lane.
 */
export type Lane = typeof LaneSchema.Type;

/**
 * The fields every target has, whatever its kind:
 *
 * - `bundles`: additional workspaces the build includes in the artifact, such as bundled development dependencies.
 * - `workspace`: the package name of the workspace it ships, the one source of its version, path and changelog.
 * - `tag`: the tag template of its releases, holding `{version}`; Changesets' `<package name>@<version>` when absent.
 * - `lanes`: the lanes it carries, an allow-list; every lane its kind can carry when absent.
 * - `ignore`: globs of files of its feeding workspaces whose changes never reach its artifact.
 * - `includeDependents`: whether the workspaces depending on
 *   its own feed it too, for an assembler such as a docs shell.
 * - `follows`: package names of other Projects' targets whose releases start a follow-on release of this one.
 */
const TARGET_FIELDS = {
  bundles: Schema.Array(Schema.NonEmptyString)
    .annotate({
      description: 'Additional workspace package names bundled into the artifact. These workspaces and their runtime dependencies feed the target.',
      examples: [['@acme/parser']],
    })
    .pipe(Schema.optionalKey),
  follows: Schema.Array(Schema.NonEmptyString)
    .annotate({
      description: "Package names of other Projects' targets whose releases start a follow-on release of this one.",
    })
    .pipe(Schema.optionalKey),
  ignore: Schema.Array(Schema.NonEmptyString)
    .annotate({
      description: "Globs of files of its feeding workspaces, relative to each workspace's folder, whose changes never reach its artifact.",
      examples: [['tests/**']],
    })
    .pipe(Schema.optionalKey),
  includeDependents: Schema.Boolean.annotate({
    description: 'Whether the workspaces depending on its own feed it too, for an assembler such as a docs site.',
  }).pipe(Schema.optionalKey),
  lanes: Schema.NonEmptyArray(LaneNameSchema)
    .annotate({
      description: 'The lanes it carries; every lane its kind can carry, but `pull_request` lanes, when absent.',
    })
    .pipe(Schema.optionalKey),
  tag: Schema.String.check(Schema.isPattern(/\{version\}/u))
    .annotate({
      description: "The tag template of the target's releases, holding `{version}`; `<package name>@<version>` when absent.",
      examples: ['widgets@{version}'],
    })
    .pipe(Schema.optionalKey),
  workspace: Schema.NonEmptyString.annotate({
    description: 'The package name of the workspace the target ships.',
    examples: ['@acme/widgets'],
  }),
};

/**
 * A workspace shipped as an npm package: `readme` names the README written for npm that its tarball carries instead of
 * the workspace's, `distTags` the dist-tag that carries a lane where it is not the lane's name (`prod` is `latest`),
 * and `secrets.npmToken` the secret that holds the npm token, `NPM_TOKEN` when absent.
 */
export const NpmTargetSchema = Schema.Struct({
  ...TARGET_FIELDS,
  distTags: Schema.Record(LaneNameSchema, Schema.NonEmptyString)
    .annotate({
      description: "The dist-tag that carries a lane, by lane, where it is not the lane's name; `prod` is carried under `latest`.",
      examples: [{ beta: 'next' }],
    })
    .pipe(Schema.optionalKey),
  kind: Schema.Literal('npm').annotate({
    description: 'Shipped as an npm package.',
  }),
  readme: Schema.NonEmptyString.annotate({
    description: "A README written for npm, relative to the workspace, that the package's tarball carries instead of the workspace's `README.md`.",
    examples: ['README.npm.md'],
  }).pipe(Schema.optionalKey),
  secrets: Schema.Struct({
    npmToken: Schema.NonEmptyString.check(
      Schema.isPattern(/^[A-Za-z_][A-Za-z0-9_]*$/u, {
        message: 'A GitHub secret name: letters, digits and underscores, not starting with a digit',
      }),
    )
      .annotate({
        description: "The name of the repository secret that holds the npm token, which the target's publish and deploy jobs read (the thin workflow passes it with `secrets: inherit`); `NPM_TOKEN` when absent.",
        examples: ['NPM_TOKEN'],
      })
      .pipe(Schema.optionalKey),
  })
    .annotate({
      description: 'The repository secrets the target publishes with.',
    })
    .pipe(Schema.optionalKey),
});

/**
 * An npm target.
 */
export type NpmTarget = typeof NpmTargetSchema.Type;

/**
 * The dist-tag an npm target carries a lane under: its `distTags` entry for
 * the lane, else `latest` for `prod` and the lane's own name for any other.
 */
export const laneDistTag = (target: NpmTarget, lane: string) => {
  return pipe(
    Option.fromUndefinedOr(target.distTags),
    Option.flatMap(Record.get(lane)),
    Option.getOrElse(() => {
      if (lane !== 'prod') {
        return lane;
      }

      return 'latest';
    }),
  );
};

/**
 * Whether a target carries a lane: its `lanes` allow-list names it; with none, every lane but a `pull_request` one,
 * which npm and Pages decline by default (a preview would wait on two-factor approval, or need a host Pages lacks).
 * A lane the target's kind declines ({@link declinedBy}) is never carried.
 */
export const carries = (target: Target, name: string, lane: Lane) => {
  if (Option.isSome(declinedBy(target.kind, lane))) {
    return false;
  }

  return Option.match(Option.fromUndefinedOr(target.lanes), {
    onNone: () => {
      return lane.source !== 'pull_request';
    },
    onSome: Array.contains(name),
  });
};

/**
 * A workspace shipped as a GitHub Pages site: `outputDirectory` is the folder of the workspace its build writes the
 * site into; either `buildScript`, a script of its manifest, or `buildTask`, a turbo task, builds it.
 */
export const PagesTargetSchema = Schema.Struct({
  ...TARGET_FIELDS,
  buildScript: Schema.NonEmptyString.annotate({
    description: "The script of the workspace's manifest that builds the site, run as `npm run <script>` in the workspace's folder, in place of a turbo task.",
    examples: ['build'],
  }).pipe(Schema.optionalKey),
  buildTask: Schema.NonEmptyString.annotate({
    description: 'The turbo task that builds the site; `build` when neither it nor `buildScript` is given.',
    examples: ['build'],
  }).pipe(Schema.optionalKey),
  kind: Schema.Literal('pages').annotate({
    description: 'Shipped as a GitHub Pages site.',
  }),
  outputDirectory: Schema.NonEmptyString.annotate({
    description: 'The folder of the workspace its build writes the site into.',
    examples: ['dist'],
  }),
});

/**
 * A Pages target.
 */
export type PagesTarget = typeof PagesTargetSchema.Type;

/**
 * A workspace shipped as release files, the assets `files` names, attached to its version's GitHub Release: a release
 * of its own, or the one of the workspace's npm or Pages target. `files` is a plain array with a check, not a
 * non-empty one, so that a configuration can make it with a `map` over its platforms.
 */
export const FilesTargetSchema = Schema.Struct({
  ...TARGET_FIELDS,
  files: Schema.Array(ReleaseFileSchema)
    .check(
      Schema.isNonEmpty({
        message: '`files` names no file: name at least one, or remove the target',
      }),
    )
    .annotate({
      description: 'The files attached to the GitHub Release, each one file of the workspace as it is or an archive packed from it.',
    }),
  kind: Schema.Literal('files').annotate({
    description: "Shipped as files attached to the version's GitHub Release.",
  }),
});

/**
 * A `files` target.
 */
export type FilesTarget = typeof FilesTargetSchema.Type;

/**
 * A target, by its `kind`.
 */
export const TargetSchema = Schema.Union([FilesTargetSchema, NpmTargetSchema, PagesTargetSchema]);

/**
 * A target.
 */
export type Target = typeof TargetSchema.Type;

/**
 * A Project's release configuration, the default export of its `release.config.ts`:
 *
 * - `name`: the Project's name.
 * - `targets`: what it ships, each a workspace shipped one way.
 * - `lanes`: its lanes by name.
 * - `verify.workflow`: the workflow file whose success on the release commit a release requires.
 * - `github.latest`: whether its stable `prod` releases claim GitHub's "latest" badge; `false` when absent.
 * - `prerelease`: the pre tag of its prerelease train, while one runs.
 */
export const ReleaseConfigSchema = Schema.Struct({
  github: Schema.Struct({
    latest: Schema.Boolean.annotate({
      description: "Whether the Project's stable releases claim the latest badge on GitHub; `false` when absent.",
    }),
  })
    .annotate({
      description: "How the Project's GitHub Releases are marked.",
    })
    .pipe(Schema.optionalKey),
  lanes: Schema.Record(LaneNameSchema, LaneSchema).annotate({
    description: "The Project's lanes by name.",
  }),
  name: ProjectNameSchema,
  prerelease: LaneNameSchema.annotate({
    description: "The pre tag of the Project's prerelease train, while one runs; its prereleases go to the lane of that name.",
    examples: ['next'],
  }).pipe(Schema.optionalKey),
  targets: Schema.NonEmptyArray(TargetSchema).annotate({
    description: 'What the Project ships, each a workspace shipped one way.',
  }),
  verify: Schema.Struct({
    workflow: Schema.String.check(Schema.isPattern(/\.ya?ml$/u)).annotate({
      description: 'The file name of the workflow in `.github/workflows/` whose success on the release commit a release requires.',
      examples: ['ci.yml'],
    }),
  }).annotate({
    description: 'The workflow whose success on the release commit a release requires.',
  }),
});

/**
 * A decoded release configuration.
 */
export type ReleaseConfig = typeof ReleaseConfigSchema.Type;

/**
 * A release configuration as it is written.
 */
export type ReleaseConfigInput = typeof ReleaseConfigSchema.Encoded;

/**
 * The secret an npm target's token is in where its configuration names none.
 */
export const DEFAULT_NPM_SECRET = 'NPM_TOKEN';

/**
 * The secret each npm target of a configuration names for its token (`secrets.npmToken`), by workspace.
 */
export type NpmTokenSecrets = { readonly [Workspace in string]: string };

/**
 * The secret each npm target of a configuration names for its token (`secrets.npmToken`), by workspace: a target that
 * names none is absent, and its jobs read {@link DEFAULT_NPM_SECRET}.
 */
export const npmTokenSecrets = (config: ReleaseConfig): NpmTokenSecrets => {
  return pipe(
    config.targets,
    Array.filterMap((target) => {
      if (target.kind !== 'npm' || Predicate.isUndefined(target.secrets?.npmToken)) {
        return Result.failVoid;
      }

      return Result.succeed(Tuple.make(target.workspace, target.secrets.npmToken));
    }),
    Record.fromEntries,
  );
};
