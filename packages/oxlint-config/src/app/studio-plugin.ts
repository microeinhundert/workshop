import { definePlugin } from 'vite-plus/lint/plugins';

import { effectRules } from './lint/registry/effect-rules.ts';
import { projectRules } from './lint/registry/project-rules.ts';
import { styleRules } from './lint/registry/style-rules.ts';
import { testsRules } from './lint/registry/tests-rules.ts';
import { typesRules } from './lint/registry/types-rules.ts';
import { uiRules } from './lint/registry/ui-rules.ts';

/**
 * The Studio's house rules: project conventions, type-evidence and readability rules, and Effect idioms that no
 * built-in Oxlint rule expresses. Each rule is registered in the module of its area in `registry/`.
 */
export default definePlugin({
  meta: {
    name: 'studio',
  },
  rules: {
    ...effectRules,
    ...projectRules,
    ...styleRules,
    ...testsRules,
    ...typesRules,
    ...uiRules,
  },
});
