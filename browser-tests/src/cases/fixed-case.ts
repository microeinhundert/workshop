import type { TestCase } from '#src/cases/test-case.ts';

/**
 * The hand-written case every run executes: a user with a finished generation finds it in the gallery and opens it.
 */
export const FIXED_CASE: TestCase = {
  bflBehaviour: 'success',
  id: 'completed-generation-in-gallery',
  scenario: [{ builder: 'completed-generations', count: 1 }],
  seededState: 'A signed-in user with a connected BFL key and one completed generation.',
  spec: 'completed-generation-in-gallery.spec.ts',
  steps: [
    { action: 'Open the gallery.', expected: 'It shows one generation, marked Ready, with its image.' },
    { action: 'Open the generation.', expected: 'The result page shows the full image.' },
  ],
  userStory: 'As a user with a finished generation, I find it in my gallery and open it to see the full image.',
  usesOneOffBuilder: false,
};
