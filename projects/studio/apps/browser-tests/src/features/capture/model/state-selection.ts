import { Array, Function, Option, pipe, Record, String } from 'effect';

import type { PerformanceBudget } from '#src/features/capture/model/performance-budget.ts';

/**
 * What `--state` of `verify` names: a capture state's folder, and, after a slash, one page or interaction of it.
 */
export interface StateSelection {
  readonly folder: string;
  readonly page: Option.Option<string>;
}

/**
 * Reads `<folder>` or `<folder>/<state>`.
 */
export const parseSelection = (value: string): StateSelection => {
  const parts = String.split(value, '/');

  return {
    folder: Array.headNonEmpty(parts),
    page: pipe(parts, Array.tailNonEmpty, Array.join('/'), Option.liftPredicate(String.isNonEmpty)),
  };
};

/**
 * The pages to capture in a folder, when every selection of that folder names one; none when the whole folder is meant.
 */
export const selectedPages = (selections: readonly StateSelection[], folder: string): Option.Option<readonly string[]> => {
  const ofFolder = Array.filter(selections, (selection) => {
    return selection.folder === folder;
  });

  const pages = Array.getSomes(
    Array.map(ofFolder, (selection) => {
      return selection.page;
    }),
  );

  if (Array.isReadonlyArrayEmpty(pages) || pages.length < ofFolder.length) {
    return Option.none();
  }

  return Option.some(pages);
};

/**
 * Whether a capture spec records the page: every page when none are named, else the named ones.
 */
export const isSelectedPage = (pages: Option.Option<readonly string[]>, name: string): boolean => {
  return Option.match(pages, {
    onNone: Function.constTrue,
    onSome: (named) => {
      return Array.contains(named, name);
    },
  });
};

/**
 * A load's vitals or an interaction's delay in the budget.
 */
type BudgetEntry = PerformanceBudget['interactions'][string] | PerformanceBudget['loads'][string];

/**
 * Whether the budget entry `<folder>/<page>` belongs to a selection.
 */
const isBudgeted = (selections: readonly StateSelection[], name: string) => {
  return Array.some(selections, ({ folder, page }) => {
    return Option.match(page, {
      onNone: () => {
        return pipe(name, String.startsWith(`${folder}/`));
      },
      onSome: (selected) => {
        return name === `${folder}/${selected}`;
      },
    });
  });
};

/**
 * The budget of what a selection captures: the loads and interactions of the selected states and pages, and the bundle
 * totals as they are. The whole budget when nothing is selected.
 */
export const restrictBudget = (budget: PerformanceBudget, selections: readonly StateSelection[]): PerformanceBudget => {
  if (Array.isReadonlyArrayEmpty(selections)) {
    return budget;
  }

  /**
   * Whether the budget entry `name` is one a selection captures.
   */
  const keep = (_entry: BudgetEntry, name: string) => {
    return isBudgeted(selections, name);
  };

  return {
    bundle: budget.bundle,
    interactions: Record.filter(budget.interactions, keep),
    loads: Record.filter(budget.loads, keep),
  };
};
