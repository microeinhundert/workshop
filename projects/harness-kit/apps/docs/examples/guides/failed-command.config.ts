import { DecisionSchema, defineConfig } from '@microeinhundert/harness-kit';
import { Duration, Effect, Predicate, String } from '@microeinhundert/harness-kit/effect';

/**
 * What the agent reads beside the error of a command that found no database.
 */
const START_THE_DATABASE = 'The database of this project runs in Docker: start it with docker compose up -d db, then run the command again.';

/**
 * A Policy written in code for a tool call that failed: a command that could not reach the database gets the way to
 * start it beside its error.
 */
export default defineConfig({
  policies: [
    {
      events: ['PostToolUseFailure'],
      failMode: 'open',
      id: 'database-hint',
      run: (input) => {
        if (Predicate.isTagged(input, 'PostToolUseFailure') && String.includes(input.error, 'ECONNREFUSED 127.0.0.1:5432')) {
          return Effect.succeed(
            DecisionSchema.cases.Context.make({
              text: START_THE_DATABASE,
            }),
          );
        }

        return Effect.succeed(DecisionSchema.cases.Allow.make({}));
      },
      timeout: Duration.seconds(1),
      tools: ['Bash'],
    },
  ],
});
