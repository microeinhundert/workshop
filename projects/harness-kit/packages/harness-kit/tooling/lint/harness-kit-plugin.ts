import { rulePlugin } from '@microeinhundert/oxlint-config/rule-kit/rule-plugin.ts';

import { noEditingToolsCopy } from './no-editing-tools-copy.ts';

/**
 * harness-kit's own lint rule, `harness-kit/no-editing-tools-copy`: it guards a constant of the kit, so it belongs to the
 * kit and not to the house preset. The rule is guarded, so a crash of it is reported once, cause first.
 */
export default rulePlugin('harness-kit', {
  'no-editing-tools-copy': {
    level: 'off',
    note: 'The package enables it for `src/**`, where a copy of the editing tools would go unnoticed (`vite.config.ts`).',
    rule: noEditingToolsCopy,
  },
}).plugin;
