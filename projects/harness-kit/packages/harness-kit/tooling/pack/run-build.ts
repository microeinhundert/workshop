import { type BuildOutput, runBuild as runBuildOf } from '@microeinhundert/bundle-freshness/shared/lib/run-build.ts';

import { BUNDLE } from './bundle-config.ts';

/**
 * Runs the package's build (`node tooling/pack/build.ts`, its output written as it comes, or collected with `capture`)
 * and fails unless it exits 0; the build lock's token is passed on when a run holds it (`runBuild` of
 * `@microeinhundert/bundle-freshness`).
 */
export const runBuild = (packageRoot: string, output: BuildOutput = 'inherit') => {
  return runBuildOf(packageRoot, BUNDLE, {
    args: ['tooling/pack/build.ts'],
    command: 'node',
    output,
  });
};
