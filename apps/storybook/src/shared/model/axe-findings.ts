import { Array, Option, pipe, Schema } from 'effect';
import type { Report } from 'storybook/preview-api';

/**
 * A place axe names: the selectors that lead to it, one per frame or shadow root on the way.
 */
const FoundPlaceSchema = Schema.Struct({
  target: Schema.Array(Schema.Union([Schema.String, Schema.Array(Schema.String)])),
});

/**
 * What one rule of axe says.
 */
const FoundRuleSchema = Schema.Struct({
  help: Schema.String,
  id: Schema.String.pipe(Schema.brand('AxeRuleId')),
  nodes: Schema.Array(FoundPlaceSchema),
});

/**
 * What Storybook's accessibility addon reports of a story: what breaks a rule, and what axe could not decide.
 */
const AxeReportSchema = Schema.Struct({
  result: Schema.Struct({
    incomplete: Schema.Array(FoundRuleSchema),
    violations: Schema.Array(FoundRuleSchema),
  }),
  type: Schema.Literal('a11y'),
});

/**
 * One rule at one place.
 */
export interface Finding {
  readonly help: string;
  readonly rule: string;
  /**
   * The selector that leads to the place.
   */
  readonly target: string;
}

/**
 * What axe says of a story.
 */
export interface Findings {
  readonly undecided: readonly Finding[];
  readonly violations: readonly Finding[];
}

/**
 * What axe could not decide and a story has looked into: the rule, the place as a selector its elements match, and what
 * proves it instead.
 */
const LookedIntoSchema = Schema.Struct({
  reason: Schema.String.check(Schema.isMinLength(20)),
  rule: Schema.String,
  target: Schema.String,
});

/**
 * An entry of a story's `parameters.undecided`.
 */
export type LookedInto = typeof LookedIntoSchema.Type;

/**
 * What the parameters of a story say it has looked into. An entry without one of its three parts fails.
 */
export const decodeLookedInto = Schema.decodeUnknownEffect(Schema.Array(LookedIntoSchema));

/**
 * Every place of every rule.
 */
const findingsIn = (rules: readonly (typeof FoundRuleSchema.Type)[]): readonly Finding[] => {
  return Array.flatMap(rules, ({ help, id, nodes }) => {
    return Array.map(nodes, ({ target }) => {
      return {
        help,
        rule: id,
        target: pipe(target, Array.flatMap(Array.ensure), Array.join(' ')),
      };
    });
  });
};

/**
 * What the reports of a story say of its accessibility, none where axe has not run.
 */
export const axeFindings = (reports: readonly Report[]): Option.Option<Findings> => {
  return pipe(
    reports,
    Array.findFirst(Schema.is(AxeReportSchema)),
    Option.map(({ result: { incomplete, violations } }) => {
      return {
        undecided: findingsIn(incomplete),
        violations: findingsIn(violations),
      };
    }),
  );
};
