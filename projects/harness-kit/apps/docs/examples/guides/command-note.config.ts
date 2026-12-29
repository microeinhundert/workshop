import { DecisionSchema, defineConfig, type LineCommand, readCommandLine } from '@microeinhundert/harness-kit';
import { Array, Duration, Effect, Option, String } from '@microeinhundert/harness-kit/effect';

/**
 * Whether a command changes the live environment: `terraform apply` in the folder that describes it.
 */
const changesProduction = ({ args, folder, program }: LineCommand) => {
  if (!Option.contains(program, 'terraform') || !Option.exists(folder, String.endsWith('/infra/production'))) {
    return false;
  }

  return Array.some(args, ({ value }) => {
    return Option.contains(value, 'apply');
  });
};

/**
 * A Policy written in code that reads the command line of a Bash call: a `terraform apply` in the live environment's
 * folder gets a note beside it.
 */
export default defineConfig({
  policies: [
    {
      events: ['PreToolUse'],
      failMode: 'open',
      id: 'production-apply',
      run: (input) => {
        return Effect.map(readCommandLine(input), ({ commands }) => {
          if (Array.some(commands, changesProduction)) {
            return DecisionSchema.cases.Context.make({
              text: 'This applies to the live environment. Compare the plan with the ticket before you report the change as done.',
            });
          }

          return DecisionSchema.cases.Allow.make({});
        });
      },
      timeout: Duration.seconds(5),
      tools: ['Bash'],
    },
  ],
});
