import { String } from 'effect';

/**
 * A rule's name: kebab-case words, as every rule of the table is named.
 */
const RULE_NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u;

/**
 * Whether a name is a rule's name.
 */
export const isRuleName = (name: string): boolean => {
  return RULE_NAME.test(name);
};

/**
 * The name the rule's constant takes: its name in camel case.
 */
export const constantName = (name: string): string => {
  return String.camelCase(name);
};
