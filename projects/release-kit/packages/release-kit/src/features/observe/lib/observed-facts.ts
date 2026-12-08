import { Effect, Option, SemVer } from 'effect';

import type { Target } from '#src/features/config/model/release-config.ts';
import { TargetUnversioned, VersionMalformed } from '#src/features/observe/model/observe-failures.ts';
import type { Workspace } from '#src/features/workspaces/model/package-manifest.ts';
import type { TagRef } from '#src/shared/model/github-records.ts';

/**
 * How many reads each fan-out of `observe` has in flight at once. The fan-outs nest (the npm targets, then each
 * target's versions, then each version's registry, release and tag reads), so this bounds each level, and what is in
 * flight across all of them is bounded by the product of the levels, not by this number.
 */
export const READ_CONCURRENCY = 4;

/**
 * The version a target's manifest declares, which its release is of.
 */
export const manifestVersion = (target: Target, workspace: Workspace) => {
  return Effect.fromOption(Option.fromUndefinedOr(workspace.manifest.version)).pipe(
    Effect.mapError(() => {
      return TargetUnversioned.make({
        fix: `Give ${workspace.name}'s manifest (${workspace.folder}/package.json) a \`version\`, such as \`0.1.0\`.`,
        message: `The ${target.kind} target ${workspace.name} has no \`version\` in its manifest, so release-kit cannot tell which release to make.`,
      });
    }),
  );
};

/**
 * A release's tag as observed: its name, and the commit it points at where it exists.
 */
export const tagFact = (name: string, found: Option.Option<TagRef>) => {
  return {
    commit: Option.map(found, (tag) => {
      return tag.commit;
    }),
    name,
  };
};

/**
 * A version read from one source of a target, failing as {@link VersionMalformed} where it is no semver version, so
 * that what orders versions by semver precedence (the plan, `approve`) only ever sees well-formed ones.
 */
export const wellFormedVersion = (workspace: string, source: string) => {
  return (version: string) => {
    return Effect.fromResult(SemVer.parse(version)).pipe(
      Effect.mapError((malformed) => {
        return VersionMalformed.make({
          fix: `Correct ${version} where it was read (a manifest's \`version\`, a dist-tag with \`npm dist-tag add\`, or the payload of a lane Deployment), then rerun.`,
          message: `${workspace} has the version ${version} in ${source}, which is no semver version (${malformed.message}), so release-kit cannot order it against the target's other versions.`,
        });
      }),
    );
  };
};
