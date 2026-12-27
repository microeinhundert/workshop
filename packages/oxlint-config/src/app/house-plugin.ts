import { rulePlugin } from '../shared/lib/rule-plugin.ts';
import { bannedMemberRules } from './lint/registry/banned-member-rules.ts';
import { effectBanApiRules } from './lint/registry/effect-ban-api-rules.ts';
import { effectBanFormRules } from './lint/registry/effect-ban-form-rules.ts';
import { effectPreferRules } from './lint/registry/effect-prefer-rules.ts';
import { effectRules } from './lint/registry/effect-rules.ts';
import { projectRules } from './lint/registry/project-rules.ts';
import { styleRules } from './lint/registry/style-rules.ts';
import { testsRules } from './lint/registry/tests-rules.ts';
import { typesRules } from './lint/registry/types-rules.ts';
import { uiRules } from './lint/registry/ui-rules.ts';

/**
 * The house rules, as one table of the areas' registries (`lint/registry/`): the plugin (`plugin.ts`) and the level the
 * preset enables each rule at.
 */
export const HOUSE_PLUGIN = rulePlugin('house', {
  ...bannedMemberRules,
  ...effectBanApiRules,
  ...effectBanFormRules,
  ...effectPreferRules,
  ...effectRules,
  ...projectRules,
  ...styleRules,
  ...testsRules,
  ...typesRules,
  ...uiRules,
});
