import { Record } from 'effect';
import { definePlugin } from 'vite-plus/lint/plugins';

import { guardedRule } from '../shared/lib/guarded-rule.ts';
import { bannedMemberRules } from './lint/registry/banned-member-rules.ts';
import { effectRules } from './lint/registry/effect-rules.ts';
import { projectRules } from './lint/registry/project-rules.ts';
import { styleRules } from './lint/registry/style-rules.ts';
import { testsRules } from './lint/registry/tests-rules.ts';
import { typesRules } from './lint/registry/types-rules.ts';
import { uiRules } from './lint/registry/ui-rules.ts';

/**
 * The house rules: project conventions, type-evidence and readability rules, and Effect idioms that no
 * built-in Oxlint rule expresses. Each rule is registered in the module of its area in `lint/registry/` and guarded, so a
 * crash of a rule is reported once, cause first.
 */
export default definePlugin({
  meta: {
    name: 'house',
  },
  rules: Record.map(
    {
      ...bannedMemberRules,
      ...effectRules,
      ...projectRules,
      ...styleRules,
      ...testsRules,
      ...typesRules,
      ...uiRules,
    },
    (rule, name) => {
      return guardedRule(`house/${name}`, rule);
    },
  ),
});
