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

/**
 * A `harness.config.ts` with a Policy on the Bash calls that failed: where the error names a module that Node cannot
 * find, it tells the agent to install the dependencies.
 */
export const FAILED_CALL_CONFIG = unindent`
  import { DecisionSchema, defineConfig, type HookInput } from '@microeinhundert/harness-kit';
  import { Duration, Effect } from '@microeinhundert/harness-kit/effect';

  const lacksModule = (input: HookInput): boolean => {
    return input._tag === 'PostToolUseFailure' && input.error.includes('Cannot find module');
  };

  export default defineConfig({
    policies: [
      {
        events: ['PostToolUseFailure'],
        failMode: 'open',
        id: 'missing-module',
        run: (input: HookInput) => {
          if (lacksModule(input)) {
            return Effect.succeed(DecisionSchema.cases.Context.make({ text: 'The dependencies are not installed: run npm ci.' }));
          }

          return Effect.succeed(DecisionSchema.cases.Allow.make({}));
        },
        timeout: Duration.seconds(1),
        tools: ['Bash'],
      },
    ],
  });
`;

/**
 * The files of a configuration that keeps its Policy in a TypeScript module beside it, as a repository whose
 * configuration outgrows one file splits it: the root file imports the module by its relative path, with its ending,
 * since Node strips the types and resolves the path itself.
 */
export const NO_PUSH_MODULES = {
  'harness.config.ts': unindent`
    import { defineConfig } from '@microeinhundert/harness-kit';
    import { Duration } from '@microeinhundert/harness-kit/effect';

    import { noPushDecision } from './tooling/harness/no-push.ts';

    export default defineConfig({
      policies: [
        {
          events: ['PreToolUse'],
          failMode: 'closed',
          id: 'no-push',
          run: noPushDecision,
          timeout: Duration.seconds(1),
          tools: ['Bash'],
        },
      ],
    });
  `,
  'tooling/harness/no-push.ts': unindent`
    import { DecisionSchema, type HookInput } from '@microeinhundert/harness-kit';
    import { Effect, Option } from '@microeinhundert/harness-kit/effect';

    const ALLOW = DecisionSchema.cases.Allow.make({});

    const REFUSAL = DecisionSchema.cases.Deny.make({ fix: 'Open a pull request instead.', reason: 'Pushing is not allowed here.' });

    export const noPushDecision = (input: HookInput) => {
      if (input._tag === 'PreToolUse' && Option.exists(input.toolInput.command, (command) => command.startsWith('git push'))) {
        return Effect.succeed(REFUSAL);
      }

      return Effect.succeed(ALLOW);
    };
  `,
};
