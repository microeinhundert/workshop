import { unindent } from '@microeinhundert/effect-kit';

/**
 * A `harness.config.ts` as a repository writes one: typed with `defineConfig` from `@microeinhundert/harness-kit`, with
 * a Policy written in code beside them that denies `git push` and uses Effect through
 * `@microeinhundert/harness-kit/effect`, the copy the bin runs on.
 */
export const NO_PUSH_CONFIG = unindent`
  import { DecisionSchema, defineConfig, type HookInput } from '@microeinhundert/harness-kit';
  import { Duration, Effect, Option } from '@microeinhundert/harness-kit/effect';

  const pushes = (input: HookInput): boolean => {
    return input._tag === 'PreToolUse' && Option.exists(input.toolInput.command, (command) => command.startsWith('git push'));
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
