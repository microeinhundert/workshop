import { Option } from 'effect';

import { COMMAND_POLICY_TIMEOUT, commandRule } from '#src/features/command/lib/command-policy.ts';
import { optionsTables } from '#src/features/command/model/command-presets.ts';
import { type CommandPolicyOptions, CommandPolicyOptionsSchema } from '#src/features/command/model/command-table.ts';
import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { policyConstructor, type PolicyRule } from '#src/features/config/model/policy-constructor.ts';
import type { PolicyOverride } from '#src/features/hook/model/policy.ts';

/**
 * The command Policy's rule for its options: the tables they give, for the agent types they name.
 */
const commandPolicyRule = (options: CommandPolicyOptions, override: Option.Option<PolicyOverride>): PolicyRule => {
  return commandRule(optionsTables(options), Option.fromUndefinedOr(options.agentTypes), override);
};

/**
 * The constructor `command-policy` (P4), a table-driven guard for any command line:
 * `{ "use": "command-policy", "id": "kubectl", "options": { "preset": "kubectl" }, "override": { "allowFile":
 * "~/.config/harness/allow.txt" } }`. Its options are a command table (`CommandPolicyOptionsSchema`), a preset, or a
 * preset with fields of its own; it fails closed, and an extending configuration keeps its options as they are.
 */
export const COMMAND_POLICY_CONSTRUCTOR = policyConstructor({
  failMode: 'closed',
  make: (options, _id, override) => {
    return commandPolicyRule(options, override);
  },
  name: PolicyConstructorNameSchema.make('command-policy'),
  options: CommandPolicyOptionsSchema,
  timeout: COMMAND_POLICY_TIMEOUT,
});
