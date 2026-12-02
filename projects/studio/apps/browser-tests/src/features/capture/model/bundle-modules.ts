import { ModuleSizesSchema } from '@microeinhundert/studio-vite-plugins/bundle-modules';
import { Array, Option, Order, pipe, Record, Schema, Tuple } from 'effect';

import { CapturedModulesSchema, type CapturedPage } from '#src/features/capture/model/captured-page.ts';

/**
 * The size of every module of the Site's browser bundle, by its name: the length of its final code, tree-shaken and
 * minified, as the dev server serves it (`moduleSizes` of `@microeinhundert/studio-vite-plugins/bundle-modules`).
 */
export type ModuleSizes = typeof ModuleSizesSchema.Type;

/**
 * The module sizes file, as JSON indented by two spaces, so a change of a module's size reads as a diff of its line.
 */
export const ModuleSizesFileSchema = Schema.fromJsonString(ModuleSizesSchema, {
  space: 2,
});

/**
 * Name of the module sizes file in the performance folder of the capture folder, next to the budget.
 */
export const MODULES_FILE = 'bundle-modules.json';

/**
 * The module sizes a capture measured, in the order of their names: those of its last measurement, since every page of
 * every state loads the same bundle. None when it measured none.
 */
export const measuredModules = (captured: readonly CapturedPage[]): Option.Option<ModuleSizes> => {
  return pipe(
    Array.filter(captured, Schema.is(CapturedModulesSchema)),
    Array.last,
    Option.map(({ sizes }) => {
      return pipe(Record.toEntries(sizes), Array.sortWith(Tuple.get(0), Order.String), Record.fromEntries);
    }),
  );
};

/**
 * A module's growth from `earlier` to its measured `size`, with the line that says it: the whole size of a new module,
 * none for a module that kept its size or shrank.
 */
const growthOf = (earlier: ModuleSizes, name: string, size: number) => {
  return Option.match(Record.get(earlier, name), {
    onNone: () => {
      return Option.some({
        growth: size,
        line: `${name}: new, ${size} B`,
      });
    },
    onSome: (before) => {
      return Option.map(
        Option.liftPredicate(size - before, (growth) => {
          return growth > 0;
        }),
        (growth) => {
          return {
            growth,
            line: `${name}: +${growth} B (${before} B to ${size} B)`,
          };
        },
      );
    },
  });
};

/**
 * One line for every module that is new or larger in `measured` than in `earlier`, the largest growth first: the name
 * and its growth in bytes, with both sizes. A module that kept its size or shrank is left out.
 */
export const moduleGrowth = (earlier: ModuleSizes, measured: ModuleSizes): readonly string[] => {
  return pipe(
    Record.toEntries(measured),
    Array.map(([name, size]) => {
      return growthOf(earlier, name, size);
    }),
    Array.getSomes,
    Array.sortWith(({ growth }) => {
      return growth;
    }, Order.flip(Order.Number)),
    Array.map(({ line }) => {
      return line;
    }),
  );
};
