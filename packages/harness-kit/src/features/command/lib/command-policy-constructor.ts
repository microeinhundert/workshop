import { Effect, Option, Predicate } from 'effect';

import { COMMAND_POLICY_TIMEOUT, commandRule } from '#src/features/command/lib/command-policy.ts';
import { optionsTables } from '#src/features/command/model/command-presets.ts';
import { type CommandPolicyOptions, CommandPolicyOptionsSchema } from '#src/features/command/model/command-table.ts';
import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { type ConstructedEntry, policyConstructor, type PolicyRule } from '#src/features/config/model/policy-constructor.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { projectPackageManager } from '#src/features/package-manager/lib/project-package-manager.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';

/**
 * The command Policy's rule for its options: the tables they give, for the agent types they name. The preset
 * `package-manager` without a `packageManager` gives the tables of every manager but the project's own, which it
 * detects for each call in the folder the Policy works in (`projectPackageManager`); a manager it cannot name fails the
 * call, which the Policy's fail mode answers.
 */
const commandPolicyRule = (options: CommandPolicyOptions, { override }: ConstructedEntry): PolicyRule => {
  const agentTypes = Option.fromUndefinedOr(options.agentTypes);
  const rule = commandRule(optionsTables(options), agentTypes, override);

  if (options.preset !== 'package-manager' || Predicate.isNotUndefined(options.packageManager)) {
    return rule;
  }

  return {
    ...rule,
    run: Effect.fnUntraced(function* (input: HookInput) {
      const { root } = yield* PolicyRoot;
      const manager = yield* projectPackageManager(root);

      const detected: CommandPolicyOptions = {
        ...options,
        packageManager: manager.name,
      };

      return yield* commandRule(optionsTables(detected), agentTypes, override).run(input);
    }),
  };
};

/**
 * The constructor `command-policy` (P4), a table-driven guard for any command line:
 * `{ "use": "command-policy", "id": "kubectl", "options": { "preset": "kubectl" }, "override": { "allowFile":
 * "~/.config/harness/allow.txt" } }`. Its options are a command table (`CommandPolicyOptionsSchema`), a preset, or a
 * preset with fields of its own; it fails closed, and an extending configuration keeps its options as they are.
 */
export const COMMAND_POLICY_CONSTRUCTOR = policyConstructor({
  failMode: 'closed',
  make: commandPolicyRule,
  name: PolicyConstructorNameSchema.make('command-policy'),
  options: CommandPolicyOptionsSchema,
  timeout: COMMAND_POLICY_TIMEOUT,
});
