import { Array, pipe, Predicate, String } from 'effect';

/**
 * What a `lint:rule` command line asks for: the diagnostic codes of the rules to report, in the order it names them, and
 * the packages to lint by directory name, every package when it names none.
 */
export interface LintRuleRequest {
  readonly codes: readonly string[];
  readonly packages: readonly string[];
}

/**
 * The diagnostic code of a rule as Oxlint's report reads it (`studio(no-throw)`): `no-throw` and `studio/no-throw` name
 * the same rule.
 */
export const diagnosticCode = (name: string): string => {
  return `studio(${pipe(name, String.replace('studio/', ''))})`;
};

/**
 * Whether an argument is the directory name of one of the given packages.
 */
const namesPackage = (packageNames: readonly string[]) => {
  return (argument: string): boolean => {
    return Array.contains(packageNames, argument);
  };
};

/**
 * Reads the arguments of `lint:rule`: an argument that is the directory name of a linted package names that package,
 * and every other one names a rule, so `no-throw no-loops site ui` asks for two rules in two packages, in one lint run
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
 * The codes of a request that name no rule of the plugin, whose rules are given by name (`no-throw`): a misspelled
 * rule, or a package name the workspace does not have.
 */
export const unknownCodes = (request: LintRuleRequest, ruleNames: readonly string[]): readonly string[] => {
  const known = Array.map(ruleNames, diagnosticCode);

  return Array.filter(request.codes, (code) => {
    return !Array.contains(known, code);
  });
};
