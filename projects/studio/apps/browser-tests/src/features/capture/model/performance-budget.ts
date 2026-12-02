import { Array, Number, Order, pipe, Record, Schema, String, Struct, Tuple } from 'effect';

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
 * The bundle totals file, as JSON indented by two spaces, so a change of the budget reads as a diff of its lines.
 */
export const BundleBudgetFileSchema = Schema.fromJsonString(PerformanceBudgetSchema.fields.bundle, {
  space: 2,
});

/**
 * The part of the budget that belongs to one state: its loads and interactions, by their `<state>/<page>` names.
 */
const StateBudgetSchema = Schema.Struct(Struct.pick(PerformanceBudgetSchema.fields, ['interactions', 'loads']));

/**
 * The budget of one state.
 */
export type StateBudget = typeof StateBudgetSchema.Type;

/**
 * The state budget file, as JSON indented by two spaces.
 */
export const StateBudgetFileSchema = Schema.fromJsonString(StateBudgetSchema, {
  space: 2,
});

/**
 * Name of the folder of the budget in the performance folder of the capture folder. It holds one file for the bundle
 * totals, which every capture measures anew, and one file per state, so two branches that capture different states
 * change different files and merge without a conflict.
 */
export const BUDGET_FOLDER = 'budget';

/**
 * Name of the bundle totals file in the budget folder.
 */
export const BUNDLE_FILE = 'bundle.json';

/**
 * Name of the folder of the state files in the budget folder.
 */
export const STATE_BUDGETS_FOLDER = 'states';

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
    Array.sortWith(([name]: readonly [string, Entry]) => {
      return name;
    }, Order.String),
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
 * The entries of a record by `<state>/<page>` name that belong to `state`.
 */
const entriesOfState = <Entry>(entries: { readonly [key: string]: Entry }, state: string) => {
  return Record.filter(entries, (_, name) => {
    return pipe(name, String.startsWith(`${state}/`));
  });
};

/**
 * The loads and interactions of the budget that belong to `state`.
 */
export const stateBudget = (budget: PerformanceBudget, state: string): StateBudget => {
  return {
    interactions: entriesOfState(budget.interactions, state),
    loads: entriesOfState(budget.loads, state),
  };
};

/**
 * Entries by name.
 */
type Entries<Entry> = { readonly [Name in string]: Entry };

/**
 * The entries of several records in one record; an entry of a later record replaces one of the same name before it.
 */
const mergedEntries = <Entry>(records: readonly Entries<Entry>[]) => {
  return Record.fromEntries(
    Array.flatMap(records, (entries) => {
      return Record.toEntries(entries);
    }),
  );
};

/**
 * The budget the bundle totals and the budgets of the states make together, their entries in alphabetical order.
 */
export const joinedBudget = (bundle: PerformanceBudget['bundle'], states: readonly StateBudget[]): PerformanceBudget => {
  return {
    bundle,
    interactions: byName(
      mergedEntries(
        Array.map(states, ({ interactions }) => {
          return interactions;
        }),
      ),
    ),
    loads: byName(
      mergedEntries(
        Array.map(states, ({ loads }) => {
          return loads;
        }),
      ),
    ),
  };
};
