import { Array, Effect, Option, pipe, Record, Schema, String } from 'effect';

import { CREDENTIALS_FIX, failedRun, type NpmRun, retryingNpm, runCommand, type Spawner, succeeded } from '#src/shared/api/npm-cli.ts';
import { packumentOf, type RegistryConnection } from '#src/shared/api/npm-registry.ts';
import { NpmCommandFailed, type NpmUnavailable, VersionAlreadyExists } from '#src/shared/model/npm-failures.ts';
import { type RegistryVersion, type StagedPublish, type StageId, StageIdSchema, type Tarball } from '#src/shared/model/npm-records.ts';

/**
 * What the npm operations past packing need: the spawner, the registry, and the npm floor's check, run once.
 */
export interface NpmContext {
  readonly floor: Effect.Effect<void, NpmCommandFailed>;
  readonly registry: RegistryConnection;
  readonly spawner: Spawner;
}

/**
 * What `npm stage list --json` prints: each staged version with its stage id.
 */
const StageListSchema = Schema.Struct({
  id: StageIdSchema,
  version: Schema.NonEmptyString,
}).pipe(Schema.Array, Schema.fromJsonString);

/**
 * What `npm stage view --json` prints, of which release-kit reads the commit, on the record or its manifest.
 */
const StageViewSchema = Schema.Struct({
  gitHead: Schema.optionalKey(Schema.NonEmptyString),
  manifest: Schema.optionalKey(
    Schema.Struct({
      gitHead: Schema.optionalKey(Schema.NonEmptyString),
    }),
  ),
}).pipe(Schema.fromJsonString);

/**
 * Reads a stage listing.
 */
export const decodeStageList = Schema.decodeEffect(StageListSchema);

/**
 * Reads a staged version's record.
 */
const decodeStageView = Schema.decodeEffect(StageViewSchema);

/**
 * The npm codes of a command refused for its credentials.
 */
const CREDENTIAL_CODES = ['E401', 'E403', 'ENEEDAUTH'];

/**
 * Whether npm refused a command for its credentials.
 */
const refusedCredentials = (run: NpmRun) => {
  return Option.exists(run.code, (code) => {
    return Array.contains(CREDENTIAL_CODES, code);
  });
};

/**
 * Runs an npm command once the floor holds, retrying a registry that cannot answer now; answers how it ended.
 */
const npm = (context: NpmContext, args: readonly string[], cwd: Option.Option<string>) => {
  return Effect.andThen(context.floor, runCommand(context.spawner, Array.prepend(args, 'npm'), cwd));
};

/**
 * Runs an npm command and decides on how it ended, retrying the whole while the registry cannot answer now.
 */
export const npmAttempt = <Value, Failure>(context: NpmContext, args: readonly string[], decide: (run: NpmRun) => Effect.Effect<Value, Failure | NpmUnavailable>) => {
  return retryingNpm(Effect.flatMap(npm(context, args, Option.none()), decide));
};

/**
 * The failure of something release-kit could not read in npm's output.
 */
export const unreadableOutput = (doing: string) => {
  return (error: { readonly message: string }) => {
    return NpmCommandFailed.make({
      fix: 'Rerun the job; should npm keep printing so, report it to release-kit with this message.',
      message: `npm's output could not be read, ${doing}: ${error.message}`,
    });
  };
};

/**
 * The commit of a staged version, from its stage record where the registry gives it.
 */
const stagedCommit = Effect.fnUntraced(function* (context: NpmContext, stageId: StageId) {
  const doing = `reading staged publish ${stageId}`;

  const run = yield* npmAttempt(context, ['stage', 'view', stageId, '--json'], (ended) => {
    if (!succeeded(ended)) {
      return Effect.fail(failedRun(doing, ended, CREDENTIALS_FIX));
    }

    return Effect.succeed(ended);
  });

  const view = yield* Effect.mapError(decodeStageView(run.stdout), unreadableOutput(doing));

  return Option.orElse(Option.fromNullishOr(view.gitHead), () => {
    return Option.fromNullishOr(view.manifest?.gitHead);
  });
});

/**
 * A staged version of a package (`npm stage list`), none where nothing of it is staged, or where the job has no npm
 * credentials, which reading staged versions needs: a tag then marks a staged version as handled.
 */
const stagedVersion = Effect.fnUntraced(function* (context: NpmContext, name: string, version: string) {
  const doing = `listing the staged versions of ${name}`;

  const listing = yield* npmAttempt(context, ['stage', 'list', name, '--json'], (run) => {
    if (succeeded(run)) {
      return Effect.asSome(Effect.mapError(decodeStageList(run.stdout), unreadableOutput(doing)));
    }

    if (refusedCredentials(run)) {
      return Effect.succeedNone;
    }

    return Effect.fail(failedRun(doing, run, CREDENTIALS_FIX));
  });

  const listed = Option.getOrElse(listing, Array.empty);

  const staged = Array.findFirst(listed, (item) => {
    return item.version === version;
  });

  if (Option.isNone(staged)) {
    return Option.none<RegistryVersion>();
  }

  const gitHead = yield* stagedCommit(context, staged.value.id);

  return Option.some<RegistryVersion>({
    gitHead,
    status: 'staged',
    version,
  });
});

/**
 * A version as the registry holds it: published (the packument, with the commit it was packed from), else staged.
 */
export const registryVersion = (context: NpmContext) => {
  return Effect.fn('Npm.version')(function* (name: string, version: string) {
    const packument = yield* packumentOf(context.registry, name);

    const published = pipe(
      packument,
      Option.flatMap((document) => {
        return Record.get(document.versions, version);
      }),
    );

    if (Option.isSome(published)) {
      return Option.some<RegistryVersion>({
        gitHead: Option.fromNullishOr(published.value.gitHead),
        status: 'published',
        version,
      });
    }

    return yield* stagedVersion(context, name, version);
  });
};

/**
 * Whether npm refused a publish because the registry holds the version.
 */
const versionTaken = (run: NpmRun) => {
  return (
    Option.exists(run.code, (code) => {
      return code === 'EPUBLISHCONFLICT' || code === 'E409';
    }) || pipe(run.stdout, String.concat(run.stderr), String.includes('cannot publish over the previously published versions'))
  );
};

/**
 * The stage id `npm stage publish` printed, in its JSON or its `(staged with id …)` line.
 */
const stageIdOf = (output: string) => {
  return pipe(
    output,
    String.match(/"stageId":\s*"([^"]+)"|staged with id ([^\s)]+)/u),
    Option.flatMap((found) => {
      return Option.orElse(Array.get(found, 1), () => {
        return Array.get(found, 2);
      });
    }),
    Option.flatMap(Option.liftPredicate(String.isNonEmpty)),
  );
};

/**
 * Stages a tarball under a dist-tag (`npm stage publish <file> --tag <dist-tag>`, the tag always explicit, since npm
 * refuses to put `latest` on an older version), failing `VersionAlreadyExists` where the registry holds the version.
 */
export const stagePublish = (context: NpmContext) => {
  return Effect.fn('Npm.stagePublish')(function* (tarball: Tarball, distTag: string) {
    const doing = `staging ${tarball.name}@${tarball.version}`;

    const run = yield* npmAttempt(context, ['stage', 'publish', tarball.file, '--tag', distTag, '--json'], (ended): Effect.Effect<NpmRun, NpmCommandFailed | NpmUnavailable | VersionAlreadyExists> => {
      if (succeeded(ended)) {
        return Effect.succeed(ended);
      }

      if (versionTaken(ended)) {
        return Effect.fail(
          VersionAlreadyExists.make({
            packageName: tarball.name,
            version: tarball.version,
          }),
        );
      }

      return Effect.fail(failedRun(doing, ended, `${CREDENTIALS_FIX} The trusted publisher must allow staged publishing.`));
    });

    const stageId = yield* Effect.mapError(Effect.fromOption(stageIdOf(run.stdout)), () => {
      return unreadableOutput(doing)({
        message: 'no stage id',
      });
    });

    const staged: StagedPublish = {
      stageId: StageIdSchema.make(stageId),
    };

    return staged;
  });
};

/**
 * Rehearses publishing a tarball under a dist-tag (`npm publish <file> --tag <dist-tag> --dry-run`), which runs every
 * check of a publish and sends nothing to the registry: a manual dry run's `Publish` step.
 */
export const publishDryRun = (context: NpmContext) => {
  return Effect.fn('Npm.publishDryRun')(function* (tarball: Tarball, distTag: string) {
    const doing = `rehearsing the publish of ${tarball.name}@${tarball.version}`;

    yield* npmAttempt(context, ['publish', tarball.file, '--tag', distTag, '--dry-run'], (ended) => {
      if (!succeeded(ended)) {
        return Effect.fail(failedRun(doing, ended, 'Make `npm publish --dry-run` of the tarball succeed (its manifest, files and dist-tag), then run the dry run again.'));
      }

      return Effect.void;
    });
  });
};

/**
 * The fix of a dist-tag move npm refused for its credentials: the trusted publisher's "Allow npm dist-tag" setting.
 */
export const DIST_TAG_FIX =
  "Turn on \"Allow npm dist-tag\" for this workflow's trusted publisher on npmjs.com (the package's Settings, Trusted publishing), and grant the job `id-token: write`; release-kit moves lanes with npm 11.21 or later, whose `npm dist-tag` signs in with the job's OIDC token.";

/**
 * Points a dist-tag at a version (`npm dist-tag add <name>@<version> <tag>`). A refusal of the credentials (401, 403)
 * is actionable, naming the trusted publisher's "Allow npm dist-tag" setting, and never retried.
 */
export const addDistTag = (context: NpmContext) => {
  return Effect.fn('Npm.addDistTag')(function* (name: string, version: string, distTag: string) {
    const doing = `moving the dist-tag ${distTag} of ${name} to ${version}`;
    yield* npmAttempt(context, ['dist-tag', 'add', `${name}@${version}`, distTag], (run) => {
      if (succeeded(run)) {
        return Effect.void;
      }

      if (refusedCredentials(run)) {
        return Effect.fail(
          NpmCommandFailed.make({
            fix: DIST_TAG_FIX,
            message: `npm refused ${doing}: ${String.trim(run.stderr)}`,
          }),
        );
      }

      return Effect.fail(failedRun(doing, run, 'Correct what npm names above, then rerun the job.'));
    });
  });
};
