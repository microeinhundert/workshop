import { Array, Number, pipe, Record, Schema, String, Struct, Tuple } from 'effect';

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
const totalOf = (files: Record.ReadonlyRecord<string, number>, extension: string) => {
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
 * The budget a capture measured: every asset any page loaded counts once.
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
    interactions: Record.fromEntries(
      Array.map(interactions, (interaction) => {
        return Tuple.make(interaction.name, Struct.pick(interaction, ['inp']));
      }),
    ),
    loads: Record.fromEntries(
      Array.map(loads, (load) => {
        return Tuple.make(load.name, load.vitals);
      }),
    ),
  };
};
