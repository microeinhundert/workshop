import { Array, Effect, pipe, Predicate, Record, Result, Schema, String } from 'effect';

/**
 * What a `lint:rule` command line asks for: the diagnostic codes of the rules to report, in the order it names them, the
 * packages to lint by package name, every package when it names none, and whether to print the run's progress.
 */
export interface LintRuleRequest {
  readonly codes: readonly string[];
  readonly packages: readonly string[];
  readonly progress: boolean;
}

/**
 * The flag that prints a line per linted package while the run goes on, instead of only the reports.
 */
const PROGRESS_FLAG = '--progress';

/**
 * The namespace and rule of a name written `<namespace>/<rule>`: a project plugin's rule (`acme/no-bare-ignore`).
 */
const NAMESPACED_RULE = /^(?<namespace>[a-z][a-z0-9-]*)\/(?<rule>[^/]+)$/u;

/**
 * The diagnostic code of a rule as Oxlint's report reads it (`house(no-throw)`): `no-throw` and `house/no-throw` name
 * the same rule, and `<namespace>/<rule>` names the rule of a project's plugin (`acme(no-bare-ignore)`).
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
 * Whether an argument is the progress flag.
 */
const isProgressFlag = (argument: string): boolean => {
  return argument === PROGRESS_FLAG;
};

/**
 * Reads the arguments of `lint:rule`: `--progress` asks for the progress lines, an argument that is the package name of a
 * linted package names that package, and every other one names a rule, so `no-throw no-loops @microeinhundert/effect-kit @microeinhundert/test-kit` asks for two rules in two packages, in one lint run
 * of each.
 */
export const lintRuleRequest = (args: readonly string[], packageNames: readonly string[]): LintRuleRequest => {
  const isPackage = namesPackage(packageNames);
  const rules = Array.filter(args, Predicate.and(Predicate.not(isPackage), Predicate.not(isProgressFlag)));

  return {
    codes: pipe(rules, Array.map(diagnosticCode), Array.dedupe),
    packages: Array.filter(args, isPackage),
    progress: Array.some(args, isProgressFlag),
  };
};

/**
 * A rule table of a configuration as `--print-config` prints it: each rule by its namespaced name (`acme/require-x`),
 * with its severity alone or as the first item beside its options.
 */
const RuleTableSchema = Schema.Record(Schema.String, Schema.Json);

/**
 * An override of the printed configuration, of which only its rules are read.
 */
const PrintedOverrideSchema = Schema.Struct({
  rules: Schema.optionalKey(RuleTableSchema),
});

/**
 * The part of a package's resolved lint configuration, as `vp lint --print-config` prints it, that says which rules it
 * turns on: its own rules and those of its overrides.
 */
const PrintedConfigSchema = Schema.Struct({
  overrides: PrintedOverrideSchema.pipe(Schema.Array, Schema.optionalKey),
  rules: Schema.optionalKey(RuleTableSchema),
}).pipe(Schema.fromJsonString);

/**
 * Reads the printed configuration's text.
 */
const decodePrintedConfig = Schema.decodeEffect(PrintedConfigSchema);

/**
 * The severities that leave a rule off.
 */
const OFF_SEVERITIES: readonly Schema.Json[] = ['allow', 'off', 0];

/**
 * Whether a rule's setting turns it on: its severity, alone or first beside its options, is none of {@link OFF_SEVERITIES}.
 */
const isOn = (setting: Schema.Json): boolean => {
  const severity = Array.isArray(setting) ? setting[0] : setting;

  return !Array.contains(OFF_SEVERITIES, severity);
};

/**
 * The diagnostic code of a rule a table turns on, by its name, where the name is namespaced.
 */
const requireEnabledCode = ([name, setting]: readonly [string, Schema.Json]) => {
  if (!isOn(setting) || !NAMESPACED_RULE.test(name)) {
    return Result.failVoid;
  }

  return Result.succeed(diagnosticCode(name));
};

/**
 * The diagnostic codes of the namespaced rules a rule table turns on.
 */
const codesOn = (rules: undefined | { readonly [Name in string]: Schema.Json }): readonly string[] => {
  return pipe(Record.toEntries(rules ?? {}), Array.filterMap(requireEnabledCode));
};

/**
 * The diagnostic codes of every namespaced rule a package's resolved lint configuration turns on, in its rules or in any
 * of its overrides, read from the text `vp lint --print-config` prints: a project plugin's rules (`acme(require-x)`)
 * appear only in the packages whose configuration loads the plugin.
 */
export const enabledCodes = Effect.fn('enabledCodes')(function* (printed: string) {
  const config = yield* decodePrintedConfig(printed);

  return pipe(
    config.overrides ?? [],
    Array.flatMap((override) => {
      return codesOn(override.rules);
    }),
    Array.appendAll(codesOn(config.rules)),
    Array.dedupe,
  );
});

/**
 * The codes of a request that name no rule of the house plugin, whose rules are given by name (`no-throw`): a misspelled
 * rule, or a package name the workspace does not have; and the codes of a project plugin's rules
 * (`acme/no-bare-ignore`) that no linted package turns on, given as `enabled` (from {@link enabledCodes}): a misspelled
 * one, or one of a plugin none of the chosen packages loads.
 */
export const unknownCodes = (request: LintRuleRequest, ruleNames: readonly string[], enabled: readonly string[]): readonly string[] => {
  const known = Array.map(ruleNames, diagnosticCode);

  return Array.filter(request.codes, (code) => {
    if (String.startsWith(code, 'house(')) {
      return !Array.contains(known, code);
    }

    return !Array.contains(enabled, code);
  });
};
