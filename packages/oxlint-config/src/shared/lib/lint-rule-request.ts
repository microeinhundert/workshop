import { Array, pipe, Predicate, String } from 'effect';

/**
 * What a `lint:rule` command line asks for: the diagnostic codes of the rules to report, in the order it names them, and
 * the packages to lint by package name, every package when it names none.
 */
export interface LintRuleRequest {
  readonly codes: readonly string[];
  readonly packages: readonly string[];
}

/**
 * The namespace and rule of a name written `<namespace>/<rule>`: a project plugin's rule (`studio/no-bare-ignore`).
 */
const NAMESPACED_RULE = /^(?<namespace>[a-z][a-z0-9-]*)\/(?<rule>[^/]+)$/u;

/**
 * The diagnostic code of a rule as Oxlint's report reads it (`house(no-throw)`): `no-throw` and `house/no-throw` name
 * the same rule, and `<namespace>/<rule>` names the rule of a project's plugin (`studio(no-bare-ignore)`).
 */
export const diagnosticCode = (name: string): string => {
  const { namespace = 'house', rule = name } = NAMESPACED_RULE.exec(name)?.groups ?? {};

  return `${namespace}(${rule})`;
};

/**
 * Whether an argument is the package name of one of the given packages.
 */
const namesPackage = (packageNames: readonly string[]) => {
  return (argument: string): boolean => {
    return Array.contains(packageNames, argument);
  };
};

/**
 * Reads the arguments of `lint:rule`: an argument that is the package name of a linted package names that package,
 * and every other one names a rule, so `no-throw no-loops @microeinhundert/effect-kit @microeinhundert/test-kit` asks for two rules in two packages, in one lint run
 * of each.
 */
export const lintRuleRequest = (args: readonly string[], packageNames: readonly string[]): LintRuleRequest => {
  const isPackage = namesPackage(packageNames);
  const rules = Array.filter(args, Predicate.not(isPackage));

  return {
    codes: pipe(rules, Array.map(diagnosticCode), Array.dedupe),
    packages: Array.filter(args, isPackage),
  };
};

/**
 * The codes of a request that name no rule of the house plugin, whose rules are given by name (`no-throw`): a misspelled
 * rule, or a package name the workspace does not have. A project plugin's rule (`studio/no-bare-ignore`) is not checked,
 * since the plugin is loaded by the packages that use it; a misspelling of one reports 0.
 */
export const unknownCodes = (request: LintRuleRequest, ruleNames: readonly string[]): readonly string[] => {
  const known = Array.map(ruleNames, diagnosticCode);

  return pipe(request.codes, Array.filter(String.startsWith('house(')), Array.difference(known));
};
