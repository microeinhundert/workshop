import type { StepSchema } from '#src/results/manifest.ts';
import type { ScenarioName } from '#src/scenarios/scenario-names.ts';

/**
 * A case the `run` command executes: the user story it covers, the scenario that seeds its state and how that state
 * reads in a report, the steps its spec performs, and the spec file below `src/specs/`.
 */
export interface TestCase {
  readonly id: string;
  readonly scenario: ScenarioName;
  readonly seededState: string;
  readonly spec: string;
  readonly steps: readonly [typeof StepSchema.Type, ...(readonly (typeof StepSchema.Type)[])];
  readonly userStory: string;
}
