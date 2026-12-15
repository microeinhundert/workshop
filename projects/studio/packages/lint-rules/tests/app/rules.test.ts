import { assert, describe, it } from '@effect/vitest';
import { HOUSE_PRESET } from '@microeinhundert/oxlint-config/preset';
import { withRulePlugins } from '@microeinhundert/oxlint-config/rule-plugins';
import { Array, Option, pipe } from 'effect';
import type { OxlintConfig } from 'vite-plus/lint';

import { STUDIO_RULES } from '#src/app/rules.ts';

/**
 * Whether a configuration's plugin list loads the Studio's plugin.
 */
const loadsStudioPlugin = (jsPlugins: OxlintConfig['jsPlugins']): boolean => {
  return pipe(Option.fromNullishOr(jsPlugins), Option.exists(Array.contains<unknown>('@microeinhundert/studio-lint-rules/plugin')));
};

describe('STUDIO_RULES', () => {
  it('adds the Studio plugin to the house preset and enables the select and message rules', () => {
    const { jsPlugins, rules } = withRulePlugins(HOUSE_PRESET, [STUDIO_RULES]);

    assert.isTrue(loadsStudioPlugin(jsPlugins));
    assert.propertyVal(rules, 'studio/prefer-studio-select', 'error');
    assert.propertyVal(rules, 'studio/no-boolean-literal-in-message', 'error');
  });

  it('leaves the rules only the Site enables off', () => {
    const { rules } = withRulePlugins(HOUSE_PRESET, [STUDIO_RULES]);

    assert.propertyVal(rules, 'studio/no-bare-ignore-in-client-module', 'off');
    assert.propertyVal(rules, 'studio/no-discarded-save-outcome', 'off');
    assert.propertyVal(rules, 'studio/no-status-literal-in-sql', 'off');
    assert.propertyVal(rules, 'studio/require-settle-call', 'off');
    assert.propertyVal(rules, 'studio/require-user-scoped-sql', 'off');
  });

  it('leaves the house preset itself without any Studio rule', () => {
    assert.isFalse(loadsStudioPlugin(HOUSE_PRESET.jsPlugins));
    assert.notProperty(HOUSE_PRESET.rules, 'studio/prefer-studio-select');
  });
});
