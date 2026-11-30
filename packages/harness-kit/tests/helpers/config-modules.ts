import { unindent } from '@studio/effect-kit';

/**
 * A `harness.config.ts` as a repository writes one: typed with `defineConfig` from `@studio/harness-kit`, with a Policy
 * written in code beside them that denies `git push` and uses Effect through `@studio/harness-kit/effect`, the copy the
 * bin runs on.
 */
export const NO_PUSH_CONFIG = unindent`
  import { DecisionSchema, defineConfig, type HookInput } from '@studio/harness-kit';
  import { Duration, Effect, Option } from '@studio/harness-kit/effect';

  const pushes = (input: HookInput): boolean => {
    return input.event === 'PreToolUse' && Option.exists(input.toolInput.command, (command) => command.startsWith('git push'));
  };

  export default defineConfig({
    policies: [
      {
        events: ['PreToolUse'],
        failMode: 'closed',
        id: 'no-push',
        run: (input: HookInput) => {
          if (pushes(input)) {
            return Effect.succeed(DecisionSchema.cases.Deny.make({ fix: 'Open a pull request instead.', reason: 'Pushing is not allowed here.' }));
          }

          return Effect.succeed(DecisionSchema.cases.Allow.make({}));
        },
        timeout: Duration.seconds(1),
        tools: ['Bash'],
      },
    ],
  });
`;
