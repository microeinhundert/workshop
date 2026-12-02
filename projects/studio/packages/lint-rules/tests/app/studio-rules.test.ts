import { assert, describe, it } from '@effect/vitest';
import { HOUSE_LINT } from '@microeinhundert/oxlint-config/preset';
import { withRulePlugins } from '@microeinhundert/oxlint-config/rule-plugins';
import { Array, Option, pipe } from 'effect';
import type { OxlintConfig } from 'vite-plus/lint';

import { STUDIO_RULES } from '#src/app/studio-rules.ts';

/**
 * Whether a configuration's plugin list loads the Studio's plugin.
 */
const loadsStudioPlugin = (jsPlugins: OxlintConfig['jsPlugins']): boolean => {
  return pipe(Option.fromNullishOr(jsPlugins), Option.exists(Array.contains<unknown>('@microeinhundert/studio-lint-rules/plugin')));
};

describe('STUDIO_RULES', () => {
  it('adds the Studio plugin to the house preset and enables the select rule', () => {
    const { jsPlugins, rules } = withRulePlugins(HOUSE_LINT, [STUDIO_RULES]);

    assert.isTrue(loadsStudioPlugin(jsPlugins));
    assert.propertyVal(rules, 'studio/prefer-studio-select', 'error');
  });

  it('leaves the house preset itself without any Studio rule', () => {
    assert.isFalse(loadsStudioPlugin(HOUSE_LINT.jsPlugins));
    assert.notProperty(HOUSE_LINT.rules, 'studio/prefer-studio-select');
  });
});
