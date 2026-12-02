import { Array, Record, Struct } from 'effect';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * A project's own lint rules as a package adds them to the house preset: the plugin modules Oxlint loads (resolved from
 * the package, so a package specifier such as `@microeinhundert/<project>-lint-rules/plugin`) and the rules they enable.
 */
export interface RulePlugin {
  readonly jsPlugins: readonly string[];
  readonly rules: NonNullable<OxlintConfig['rules']>;
}

/**
 * A lint configuration with rule plugins added: their plugin modules after the configuration's own, and their rules
 * over its rules. The house preset knows no project's rules; a project adds its own here.
 */
export const withRulePlugins = (config: OxlintConfig, plugins: readonly RulePlugin[]): OxlintConfig => {
  return {
    ...config,
    jsPlugins: [
      ...(config.jsPlugins ?? []),
      ...Array.flatMap(plugins, ({ jsPlugins }) => {
        return jsPlugins;
      }),
    ],
    rules: Struct.assign(
      config.rules ?? {},
      Record.fromEntries(
        Array.flatMap(plugins, ({ rules }) => {
          return Record.toEntries(rules);
        }),
      ),
    ),
  };
};
