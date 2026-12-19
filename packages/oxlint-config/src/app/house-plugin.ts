import { rulePlugin } from '../shared/lib/rule-plugin.ts';
import { bannedMemberRules } from './lint/registry/banned-member-rules.ts';
import { effectBanApiRules } from './lint/registry/effect-ban-api-rules.ts';
import { effectBanFormRules } from './lint/registry/effect-ban-form-rules.ts';
import { effectMoreRules } from './lint/registry/effect-more-rules.ts';
import { effectPreferMoreRules } from './lint/registry/effect-prefer-more-rules.ts';
import { effectPreferRules } from './lint/registry/effect-prefer-rules.ts';
import { effectRules } from './lint/registry/effect-rules.ts';
import { projectMoreRules } from './lint/registry/project-more-rules.ts';
import { projectRules } from './lint/registry/project-rules.ts';
import { styleMoreRules } from './lint/registry/style-more-rules.ts';
import { styleRules } from './lint/registry/style-rules.ts';
import { testsMoreRules } from './lint/registry/tests-more-rules.ts';
import { testsRules } from './lint/registry/tests-rules.ts';
import { typesMoreRules } from './lint/registry/types-more-rules.ts';
import { typesRules } from './lint/registry/types-rules.ts';
import { uiMoreRules } from './lint/registry/ui-more-rules.ts';
import { uiRules } from './lint/registry/ui-rules.ts';

/**
 * The house rules, as one table of the areas' registries (`lint/registry/`): the plugin (`plugin.ts`) and the level the
 * preset enables each rule at.
 */
export const HOUSE_PLUGIN = rulePlugin('house', {
  ...bannedMemberRules,
  ...effectBanApiRules,
  ...effectBanFormRules,
  ...effectMoreRules,
  ...effectPreferMoreRules,
  ...effectPreferRules,
  ...effectRules,
  ...projectMoreRules,
  ...projectRules,
  ...styleMoreRules,
  ...styleRules,
  ...testsMoreRules,
  ...testsRules,
  ...typesMoreRules,
  ...typesRules,
  ...uiMoreRules,
  ...uiRules,
});
