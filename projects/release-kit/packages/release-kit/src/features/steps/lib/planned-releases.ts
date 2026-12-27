import { Effect, Option, Struct } from 'effect';

import type { PlannedRelease } from '#src/features/plan/model/release-plan.ts';
import { type BuiltArtifact, requireBuiltArtifact } from '#src/features/steps/model/artifact.ts';

/**
 * Runs one effect per planned release, in order.
 */
export const eachRelease = <Value, Failure, Requirements>(releases: readonly PlannedRelease[], step: (release: PlannedRelease) => Effect.Effect<Value, Failure, Requirements>) => {
  return Effect.forEach(releases, step, {
    concurrency: 1,
  });
};

/**
 * The npm artifact the build job made for a planned release (`requireBuiltArtifact`), refused where it is missing or
 * was built from another commit than the one the run releases.
 */
export const artifactFor = (artifacts: readonly BuiltArtifact[], release: PlannedRelease) => {
  return Effect.fromResult(requireBuiltArtifact(artifacts, 'npm', release));
};

/**
 * The run's build of a planned release as the probe reads it: the tarball of its artifact, failing where the build
 * job made none or made it from another commit, since npm records a staged version's tarball, not its commit.
 */
export const runBuild = (artifacts: readonly BuiltArtifact[], release: PlannedRelease) => {
  return Option.some(Effect.map(artifactFor(artifacts, release), Struct.get('tarball')));
};
