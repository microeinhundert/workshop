import { Schema } from 'effect';

/**
 * The steps a release acts through, each a probe that re-reads the durable fact it would create and an action that
 * creates it: `Build` (the artifact), `Publish` (the registry version, staged for approval on npm), `Tag` (the tag on
 * the released commit) and `GitHubRelease` (the draft with the changelog entry and the artifact attached), in the order
 * they run. What a run does beyond them (the release pull request, the verify workflow, the deployments into the
 * lanes) is not a step of this list: the jobs of the reusable workflow run it.
 */
export const StepSchema = Schema.Literals(['Build', 'Publish', 'Tag', 'GitHubRelease']);

/**
 * A step.
 */
export type Step = typeof StepSchema.Type;

/**
 * The steps of a versioned npm release, in the order they run: every step of {@link StepSchema}. A planned release
 * carries them in the plan's JSON, which is all that reads them; the order the jobs run them in is the jobs' own.
 */
export const NPM_RELEASE_STEPS: readonly Step[] = StepSchema.literals;
