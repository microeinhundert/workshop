import { DecisionSchema, defineConfig, type HookInput } from '@microeinhundert/harness-kit';
import { Duration, Effect, Option, Predicate, String } from '@microeinhundert/harness-kit/effect';

/**
 * Whether a tool call writes a `.env` file.
 */
const writesEnvFile = (input: HookInput) => {
  if (!Predicate.isTagged(input, 'PreToolUse')) {
    return false;
  }

  return Option.exists(input.toolInput.filePath, String.endsWith('.env'));
};

/**
 * A Policy written in code beside the entries: it refuses every write of a `.env` file and allows every other call.
 */
export default defineConfig({
  policies: [
    {
      events: ['PreToolUse'],
      failMode: 'closed',
      id: 'no-env-files',
      run: (input) => {
        if (writesEnvFile(input)) {
          return Effect.succeed(
            DecisionSchema.cases.Deny.make({
              fix: 'Write the variable into .env.example and ask a person to set it.',
              reason: 'An agent does not write .env files, which hold secrets.',
            }),
          );
        }

        return Effect.succeed(DecisionSchema.cases.Allow.make({}));
      },
      timeout: Duration.seconds(1),
      tools: ['Write', 'Edit'],
    },
  ],
});
