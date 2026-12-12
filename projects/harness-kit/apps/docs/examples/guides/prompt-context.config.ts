import { DecisionSchema, defineConfig } from '@microeinhundert/harness-kit';
import { Duration, Effect, Predicate, String } from '@microeinhundert/harness-kit/effect';

/**
 * What the agent reads beside a prompt that asks for a release.
 */
const RELEASE_CHECKLIST = 'Releases follow docs/releasing.md: bump the version in a pull request of its own, and let a person tag the merged commit.';

/**
 * A Policy written in code that adds context instead of refusing: a prompt that mentions a release gets the team's
 * checklist beside it.
 */
export default defineConfig({
  policies: [
    {
      events: ['UserPromptSubmit'],
      failMode: 'open',
      id: 'release-checklist',
      run: (input) => {
        if (Predicate.isTagged(input, 'UserPromptSubmit') && String.includes(String.toLowerCase(input.prompt), 'release')) {
          return Effect.succeed(
            DecisionSchema.cases.Context.make({
              text: RELEASE_CHECKLIST,
            }),
          );
        }

        return Effect.succeed(DecisionSchema.cases.Allow.make({}));
      },
      timeout: Duration.seconds(1),
    },
  ],
});
