import type { RuleTable } from '../../../shared/lib/rule-plugin.ts';
import { componentPropsDoc } from '../component-props-doc.ts';
import { noDirectDom } from '../no-direct-dom.ts';
import { pagePlacement } from '../page-placement.ts';

/**
 * Rules on components, pages and the DOM.
 */
export const uiRules: RuleTable = {
  'component-props-doc': {
    level: 'error',
    rule: componentPropsDoc,
  },
  'no-direct-dom': {
    level: 'error',
    rule: noDirectDom,
  },
  'page-placement': {
    level: 'error',
    rule: pagePlacement,
  },
};
