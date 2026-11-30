import { Array, Function, Number, Option, Order, pipe, Record, Schema, String, Struct, Tuple } from 'effect';

import { CapturedInteractionSchema, CapturedLoadSchema, type CapturedPage } from '#src/features/capture/model/captured-page.ts';

/**
 * The performance budget of the Site: the gzipped totals of all scripts and all stylesheets a captured page loads (no
 * list of their files, whose hashed names change with every build), the Web Vitals of every captured page load and the Interaction to Next Paint of every
 * captured interaction, by their names. A later capture keeps within it when no total, vital or interaction is larger.
 */
const PerformanceBudgetSchema = Schema.Struct({
  bundle: Schema.Struct({
    cssGzipBytes: Schema.Finite,
    jsGzipBytes: Schema.Finite,
  }),
  interactions: Schema.Record(
    Schema.String,
    Schema.Struct({
      inp: Schema.Finite,
    }),
  ),
  loads: Schema.Record(Schema.String, CapturedLoadSchema.fields.vitals),
});

/**
 * The performance budget of the Site.
 */
export type PerformanceBudget = typeof PerformanceBudgetSchema.Type;

/**
 * The budget file, as JSON indented by two spaces, so a change of the budget reads as a diff of its lines.
 */
export const PerformanceBudgetFileSchema = Schema.fromJsonString(PerformanceBudgetSchema, {
  space: 2,
});

/**
 * Name of the budget file in the capture folder.
 */
export const BUDGET_FILE = 'performance-budget.json';

/**
 * The sum of the sizes of the files whose path ends with `extension`.
 */
const totalOf = (files: { readonly [key: string]: number }, extension: string) => {
  return pipe(
    files,
    Record.filter((_, path) => {
      return pipe(path, String.endsWith(extension));
    }),
    Record.values,
    Number.sumAll,
  );
};

/**
 * The gzipped size of every script and stylesheet any captured page loaded, by its path; each counts once.
 */
export const assetSizes = (captured: readonly CapturedPage[]) => {
  const loads = Array.filter(captured, Schema.is(CapturedLoadSchema));

  return Record.fromEntries(
    Array.flatMap(loads, (load) => {
      return Array.map(load.assets, (asset) => {
        return Tuple.make(asset.path, asset.gzipBytes);
      });
    }),
  );
};

/**
 * The entries of a record by name, in alphabetical order, so a budget file lists them the same way whichever states a
 * capture covered.
 */
const byName = <Entry>(entries: { readonly [key: string]: Entry }) => {
  return pipe(
    Record.toEntries(entries),
    Array.sort(
      Order.mapInput(Order.String, ([name]: readonly [string, Entry]) => {
        return name;
      }),
    ),
    Record.fromEntries,
  );
};

/**
 * The budget a capture measured: every asset any page loaded counts once; loads and interactions are in alphabetical
 * order.
 */
export const performanceBudget = (captured: readonly CapturedPage[]): PerformanceBudget => {
  const loads = Array.filter(captured, Schema.is(CapturedLoadSchema));
  const interactions = Array.filter(captured, Schema.is(CapturedInteractionSchema));

  const files = assetSizes(captured);

  return {
    bundle: {
      cssGzipBytes: totalOf(files, '.css'),
      jsGzipBytes: totalOf(files, '.js'),
    },
    interactions: byName(
      Record.fromEntries(
        Array.map(interactions, (interaction) => {
          return Tuple.make(interaction.name, Struct.pick(interaction, ['inp']));
        }),
      ),
    ),
    loads: byName(
      Record.fromEntries(
        Array.map(loads, (load) => {
          return Tuple.make(load.name, load.vitals);
        }),
      ),
    ),
  };
};

/**
 * The entries of a budget by `<state>/<page>` name that belong to none of the states.
 */
const entriesOfOtherStates = <Entry>(entries: { readonly [key: string]: Entry }, states: readonly string[]) => {
  return Record.filter(entries, (_, name) => {
    return !Array.some(states, (state) => {
      return pipe(name, String.startsWith(`${state}/`));
    });
  });
};

/**
 * The budget of a capture of some `states` only, on top of the `earlier` budget: its loads and interactions of the other
 * states stay as they are and the measured entries of the captured states replace the earlier ones, all in alphabetical
 * order. The totals are the measured ones, since the bundle is the same whichever state is captured. Without an earlier
 * budget the measured one stands.
 */
export const mergedBudget = (measured: PerformanceBudget, earlier: Option.Option<PerformanceBudget>, states: readonly string[]): PerformanceBudget => {
  return Option.match(earlier, {
    onNone: Function.constant(measured),
    onSome: (budget) => {
      return {
        bundle: measured.bundle,
        interactions: byName(Struct.assign(entriesOfOtherStates(budget.interactions, states), measured.interactions)),
        loads: byName(Struct.assign(entriesOfOtherStates(budget.loads, states), measured.loads)),
      };
    },
  });
};
