import { Schema } from 'effect';

/**
 * The steps a release acts through, each a probe that re-reads the durable fact it would create and an action that
 * creates it: `Build` (the artifact), `Publish` (the registry version, staged for approval on npm), `Tag` (the tag on
 * the released commit) and `GitHubRelease` (the draft with the changelog entry and the artifact attached).
 * `OpenReleasePr`, `Verify`, `Deploy` and `Teardown` join with their tickets.
 */
export const StepSchema = Schema.Literals(['Build', 'Publish', 'Tag', 'GitHubRelease']);

/**
 * A step.
 */
export type Step = typeof StepSchema.Type;

/**
 * The steps of a versioned npm release, in the order they run.
 */
export const NPM_RELEASE_STEPS: readonly Step[] = ['Build', 'Publish', 'Tag', 'GitHubRelease'];
