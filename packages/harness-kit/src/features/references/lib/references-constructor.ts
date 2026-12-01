import { Duration, Function } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { ReferencesOptionsSchema } from '#src/features/references/model/references-options.ts';

/**
 * `references` (P14): `{ "use": "references", "id": "references", "options": { "kinds": ["tracker_key",
 * "hash_number", "owner_repo_number", "pr_word_number"], "keyPrefixes": ["T"], "ruleDoc": "rules/writing.md" } }`,
 * every option optional, blocks a stop once per state while the final reply names a tracker key, `#123`,
 * `owner/repo#123` or "PR 123" without its link. It fails open, since a reply it cannot read should not hold the agent.
 */
export const REFERENCES_CONSTRUCTOR = builtInConstructor({
  decide: ({ referencesRule }, options, entry) => {
    return referencesRule(options, entry);
  },
  failMode: 'open',
  matchers: Function.constant({
    events: ['Stop'],
  }),
  name: PolicyConstructorNameSchema.make('references'),
  options: ReferencesOptionsSchema,
  rules: () => {
    return import('#src/features/references/lib/references-rule.ts');
  },
  timeout: Duration.seconds(10),
});
