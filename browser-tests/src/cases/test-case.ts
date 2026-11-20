import type { BflBehaviour } from '#src/bfl/bfl-behaviour.ts';
import type { StepSchema } from '#src/results/manifest.ts';
import type { Scenario } from '#src/scenarios/scenario.ts';

/**
 * A case the `run` command executes: the user story it covers, the scenario that seeds its state and how that state
 * reads in a report, how the fake BFL behaves while its spec runs, the steps the spec performs, and the spec file
 * below `src/specs/`. A case whose state no catalogue builder covers seeds the rest in its spec, through the app's
 * own tools, and says so with `usesOneOffBuilder`.
 */
export interface TestCase {
  readonly bflBehaviour: BflBehaviour;
  readonly id: string;
  readonly scenario: Scenario;
  readonly seededState: string;
  readonly spec: string;
  readonly steps: readonly [typeof StepSchema.Type, ...(readonly (typeof StepSchema.Type)[])];
  readonly userStory: string;
  readonly usesOneOffBuilder: boolean;
}
