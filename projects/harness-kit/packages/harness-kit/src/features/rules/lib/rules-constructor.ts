// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Function } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { RulesOptionsSchema, rulesSettings } from '#src/features/rules/model/rules-options.ts';
import { SESSION_START_TIMEOUT, sessionStartTimeout } from '#src/features/session/model/session-start-deadline.ts';

/**
 * The constructor `rules` (P1): `{ "use": "rules", "id": "rules", "options": { "sources": [{ "from": "rules", "scope":
 * "always" }, { "from": "rules/stacks/{stack}", "into": "{stack}", "scope": "stack" }, { "from":
 * "rules/groups/{group}", "into": "{stack}", "scope": "group" }] } }` copies rule files into the project at
 * `harness-kit settings sync`, where Claude Code reads them as project rules (`.claude/rules/`): it removes the files
 * it wrote before from its target (`.claude/rules/harness` by default, always below `.claude/rules/`; files of another
 * owner stay) and writes the rules of every source that applies to the repository's stack and its project's group, a
 * group variant replacing the stack rule of the same name, so a rule of a stack the repository no longer has is gone.
 * The target is committed with the settings, and `settings check` reports it when it is out of date. No hook runs it.
 * It writes nothing into the home folder or the Claude Code configuration folder, and no change of its options loosens
 * a guardrail, since it guards nothing.
 */
export const RULES_CONSTRUCTOR = builtInConstructor({
  decide: ({ rulesRule }, options, entry) => {
    return rulesRule(options, entry);
  },
  failMode: 'open',
  loosenings: () => {
    return Array.empty<string>();
  },
  matchers: Function.constant({
    events: [],
    onSettingsSync: true,
  }),
  name: 'rules',
  options: RulesOptionsSchema,
  rules: () => {
    return import('#src/features/rules/lib/rules-rule.ts');
  },
  timeout: SESSION_START_TIMEOUT,
  timeoutOf: (options) => {
    return sessionStartTimeout(rulesSettings(options).deadline);
  },
});
