export { buildBundle } from '#src/shared/lib/build-bundle.ts';

export { buildIfStale } from '#src/shared/lib/build-if-stale.ts';

export { ageOf } from '#src/shared/lib/build-lock-guard.ts';

export { underBuildLock } from '#src/shared/lib/build-lock.ts';

export { bundleGlobalSetup, type GlobalSetupBuild } from '#src/shared/lib/bundle-global-setup.ts';

export { bundledSources, SOURCE_HASHES_FILE, sourceHashes } from '#src/shared/lib/bundle-hashes.ts';

export { bundleProblem } from '#src/shared/lib/bundle-problem.ts';

export { bundleProblemText, ensureBundle } from '#src/shared/lib/bundle-setup.ts';

export { distRequires } from '#src/shared/lib/dist-requires.ts';

export { ensureBuilt } from '#src/shared/lib/ensure-built.ts';

export { type KitPretest, pretestProgram, runKitProgram, runPackBuild } from '#src/shared/lib/kit-programs.ts';

export { pack } from '#src/shared/lib/pack.ts';

export { type RecordedBuild, withRecordedSources } from '#src/shared/lib/recorded-sources.ts';

export { type BuildOutput, runBuild } from '#src/shared/lib/run-build.ts';

export { buildInStaging } from '#src/shared/lib/staged-build.ts';

export type { BundleConfig } from '#src/shared/model/bundle-config.ts';

export { withBuildFailureReport } from '#src/shared/model/pack-failures.ts';
