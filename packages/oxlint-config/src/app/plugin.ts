import { HOUSE_PLUGIN } from './house-plugin.ts';

/**
 * The house rules: project conventions, type-evidence and readability rules, and Effect idioms that no built-in Oxlint rule
 * expresses. Each rule is registered in the module of its area in `lint/registry/` and guarded, so a crash of a rule is
 * reported once, cause first.
 */
export default HOUSE_PLUGIN.plugin;
