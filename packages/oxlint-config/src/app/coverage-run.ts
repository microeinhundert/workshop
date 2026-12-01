import { Config, Effect } from 'effect';

/**
 * The environment variable every package's `npm run test:coverage` sets (`STUDIO_COVERAGE=true vp test`).
 */
export const COVERAGE_VARIABLE = 'STUDIO_COVERAGE';

/**
 * Whether this is the test run of `npm run test:coverage`, read once as `Config.Boolean` of {@link COVERAGE_VARIABLE}.
 * Every package's `vite.config.ts` turns its coverage on with it (`coverage.enabled`), so the script passes Vitest no
 * flag and arguments after `npm run test:coverage --` (`run`, files, `--coverage.include`) read as they would after
 * `vp test`. Vite loads a configuration outside any application runtime, so the read runs its effect here, the one
 * module of the workspace's configurations that does.
 */
export const COVERAGE = Config.Boolean(COVERAGE_VARIABLE).pipe(Config.withDefault(false), Effect.runSync);
