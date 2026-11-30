import { Duration, Struct } from 'effect';

import { type CommandPolicyOptions, CommandPolicyOptionsSchema } from '#src/features/command/model/command-table.ts';
import { builtInConstructor, type RuleMatchers } from '#src/features/config/lib/built-in-constructor.ts';
import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';

/**
 * How long the command Policy may take by default: long enough for a context command and the list files.
 */
const COMMAND_POLICY_TIMEOUT = Duration.seconds(10);

/**
 * The calls the command Policy screens: Bash calls about to run, of the agent types its options name (`agentTypes`), or
 * of every agent.
 */
const commandMatchers = (options: CommandPolicyOptions): RuleMatchers => {
  return {
    ...Struct.pick(options, ['agentTypes']),
    events: ['PreToolUse'],
    tools: ['Bash'],
  };
};

/**
 * The constructor `command-policy` (P4), a table-driven guard for any command line:
 * `{ "use": "command-policy", "id": "kubectl", "options": { "preset": "kubectl" }, "override": { "allowFile":
 * "~/.config/harness/allow.txt" } }`. Its options are a command table (`CommandPolicyOptionsSchema`), a preset, or a
 * preset with fields of its own, screened by `command-policy-rule.ts`; it fails closed, and an extending configuration
 * keeps its options as they are.
 */
export const COMMAND_POLICY_CONSTRUCTOR = builtInConstructor({
  decide: ({ commandPolicyRule }, options, entry) => {
    return commandPolicyRule(options, entry);
  },
  failMode: 'closed',
  matchers: commandMatchers,
  name: PolicyConstructorNameSchema.make('command-policy'),
  options: CommandPolicyOptionsSchema,
  rules: () => {
    return import('#src/features/command/lib/command-policy-rule.ts');
  },
  timeout: COMMAND_POLICY_TIMEOUT,
});
