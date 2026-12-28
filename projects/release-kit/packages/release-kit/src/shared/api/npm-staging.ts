import { Array, Effect, Option, pipe, Record, Schema, String } from 'effect';

import { CREDENTIALS_FIX, failedRun, hasSucceeded, type NpmRun } from '#src/shared/api/npm-cli.ts';
import { isCredentialRefusal, npmAttempt, type NpmContext, unreadableOutput } from '#src/shared/api/npm-context.ts';
import { packumentOf } from '#src/shared/api/npm-registry.ts';
import { type NpmCommandFailed, type NpmUnavailable, VersionAlreadyExists } from '#src/shared/model/npm-failures.ts';
import { type RegistryVersion, type StagedPublish, type StageId, StageIdSchema, type Tarball } from '#src/shared/model/npm-records.ts';

/**
 * What `npm stage list --json` prints: each staged version with its stage id.
 */
const StageListSchema = Schema.Struct({
  id: StageIdSchema,
  version: Schema.NonEmptyString,
}).pipe(Schema.Array, Schema.fromJsonString);

/**
 * What `npm stage view --json` prints, of which release-kit reads the staged tarball's `shasum`: the record names no
 * commit.
 */
const StageViewSchema = Schema.Struct({
  shasum: Schema.NonEmptyString,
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
 * The `shasum` of a staged version's tarball, from its stage record.
 */
const stagedShasum = Effect.fnUntraced(function* (context: NpmContext, stageId: StageId) {
  const doing = `reading staged publish ${stageId}`;

  const run = yield* npmAttempt(context, ['stage', 'view', stageId, '--json'], (ended) => {
    if (!hasSucceeded(ended)) {
      return Effect.fail(failedRun(doing, ended, CREDENTIALS_FIX));
    }

    return Effect.succeed(ended);
  });

  const view = yield* Effect.mapError(decodeStageView(run.stdout), unreadableOutput(doing));

  return view.shasum;
});

/**
 * A staged version of a package (`npm stage list`), none where nothing of it is staged, or where the job has no npm
 * credentials, which reading staged versions needs: a tag then marks a staged version as handled.
 */
const stagedVersion = Effect.fnUntraced(function* (context: NpmContext, name: string, version: string) {
  const doing = `listing the staged versions of ${name}`;

  const listing = yield* npmAttempt(context, ['stage', 'list', name, '--json'], (run) => {
    if (hasSucceeded(run)) {
      return Effect.asSome(Effect.mapError(decodeStageList(run.stdout), unreadableOutput(doing)));
    }

    if (isCredentialRefusal(run)) {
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

  const shasum = yield* stagedShasum(context, staged.value.id);

  return Option.some<RegistryVersion>({
    gitHead: Option.none(),
    shasum: Option.some(shasum),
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
        shasum: Option.fromNullishOr(published.value.dist?.shasum),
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
const isVersionTaken = (run: NpmRun) => {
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
      if (hasSucceeded(ended)) {
        return Effect.succeed(ended);
      }

      if (isVersionTaken(ended)) {
        return Effect.fail(
          VersionAlreadyExists.make({
            packageName: tarball.name,
            version: tarball.version,
          }),
        );
      }

      return Effect.fail(failedRun(doing, ended, `${CREDENTIALS_FIX} The trusted publisher must allow staged publishing.`));
    });

    const stageId = yield* Effect.fromOption(stageIdOf(run.stdout), () => {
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
      if (!hasSucceeded(ended)) {
        return Effect.fail(failedRun(doing, ended, 'Make `npm publish --dry-run` of the tarball succeed (its manifest, files and dist-tag), then run the dry run again.'));
      }

      return Effect.void;
    });
  });
};
