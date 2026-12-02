import { guardedRule } from '@microeinhundert/oxlint-config/rule-kit/guarded-rule.ts';
import { definePlugin } from 'vite-plus/lint/plugins';

import { noEditingToolsCopy } from './no-editing-tools-copy.ts';

/**
 * harness-kit's own lint rule, `harness-kit/no-editing-tools-copy`: it guards a constant of the kit, so it belongs to the
 * kit and not to the house preset. The rule is guarded, so a crash of it is reported once, cause first.
 */
export default definePlugin({
  meta: {
    name: 'harness-kit',
  },
  rules: {
    'no-editing-tools-copy': guardedRule('harness-kit/no-editing-tools-copy', noEditingToolsCopy),
  },
});
