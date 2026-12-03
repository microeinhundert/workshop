import { Array, Option, pipe, Record, Schema } from 'effect';

import { CapturedCheckSchema, type CapturedPage, type LoadVitals } from '#src/features/capture/model/captured-page.ts';
import { assetSizes, type PerformanceBudget, performanceBudget } from '#src/features/capture/model/performance-budget.ts';

/**
 * What `verify` holds a capture to beyond the screenshots, axe and the sizes and layout shifts, which a machine
 * measures the same however busy it is: whether the timings (Largest Contentful Paint, Time to First Byte and
 * Interaction to Next Paint) must keep within the budget too, which only a quiet machine measures comparably, and
 * whether the bundle totals are held to it (not when the capture loaded only some pages, whose bundle is not the whole one).
 */
export interface VerificationOptions {
  readonly bundle: boolean;
  readonly timings: boolean;
}

/**
 * The vitals of a load `verify` compares with the budget, with and without the timings.
 */
const comparedVitals = ({ timings }: VerificationOptions): readonly (keyof LoadVitals)[] => {
  if (timings) {
    return ['cls', 'lcp', 'ttfb'];
  }

  return ['cls'];
};

/**
 * What each page check found, under the page and width it found it at.
 */
const checkProblems = (captured: readonly CapturedPage[]) => {
  const checks = Array.filter(captured, Schema.is(CapturedCheckSchema));

  return Array.flatMap(checks, (check) => {
    return Array.map(check.problems, (problem) => {
      return `${check.name}: ${problem}`;
    });
  });
};

/**
 * A measure over its budget, said with both numbers.
 */
const overBudget = (subject: string, measured: number, budgeted: number) => {
  if (measured <= budgeted) {
    return Option.none();
  }

  return Option.some(`${subject}: ${measured}, over the budget of ${budgeted}`);
};

/**
 * The scripts and stylesheets over their gzipped totals.
 */
const bundleProblems = (measured: PerformanceBudget, budget: PerformanceBudget, { bundle }: VerificationOptions) => {
  if (!bundle) {
    return [];
  }

  return Array.getSomes([overBudget('scripts (gzipped bytes)', measured.bundle.jsGzipBytes, budget.bundle.jsGzipBytes), overBudget('stylesheets (gzipped bytes)', measured.bundle.cssGzipBytes, budget.bundle.cssGzipBytes)]);
};

/**
 * The budgeted page loads the capture did not reach or whose compared vitals are over their budget.
 */
const loadProblems = (measured: PerformanceBudget, budget: PerformanceBudget, options: VerificationOptions) => {
  return Array.flatMap(Record.toEntries(budget.loads), ([name, budgeted]) => {
    return Option.match(Record.get(measured.loads, name), {
      onNone: () => {
        return [`${name}: not captured`];
      },
      onSome: (vitals) => {
        return Array.getSomes(
          Array.map(comparedVitals(options), (vital) => {
            return overBudget(`${name} ${vital}`, vitals[vital], budgeted[vital]);
          }),
        );
      },
    });
  });
};

/**
 * The budgeted interactions the capture did not reach, and, with the timings, those over their Interaction to Next
 * Paint.
 */
const interactionProblems = (measured: PerformanceBudget, budget: PerformanceBudget, { timings }: VerificationOptions) => {
  return Array.flatMap(Record.toEntries(budget.interactions), ([name, budgeted]) => {
    return Option.match(Record.get(measured.interactions, name), {
      onNone: () => {
        return [`${name}: not captured`];
      },
      onSome: ({ inp }) => {
        if (!timings) {
          return [];
        }

        return Option.toArray(overBudget(`${name} inp`, inp, budgeted.inp));
      },
    });
  });
};

/**
 * Everything a capture does not hold to: the screenshots that differ from the baseline and the axe violations at
 * every width, the bundle totals and layout shifts over the budget, every budgeted page or interaction it did not
 * reach, and, with the timings, the paints, first bytes and interactions over the budget. None when it holds.
 */
export const verificationProblems = (captured: readonly CapturedPage[], budget: PerformanceBudget, options: VerificationOptions) => {
  const measured = performanceBudget(captured);

  return pipe(checkProblems(captured), Array.appendAll(bundleProblems(measured, budget, options)), Array.appendAll(loadProblems(measured, budget, options)), Array.appendAll(interactionProblems(measured, budget, options)));
};

/**
 * What a capture measured, one line each, beside its budget: the bundle totals, the gzipped size of every script and
 * stylesheet (which the budget does not list, as their names change with every build), every load's paints, shift and first
 * byte, and every interaction's Interaction to Next Paint.
 */
export const measuredSummary = (captured: readonly CapturedPage[], budget: PerformanceBudget) => {
  const measured = performanceBudget(captured);

  const bundle = [`scripts ${measured.bundle.jsGzipBytes} B gzipped (budget ${budget.bundle.jsGzipBytes})`, `stylesheets ${measured.bundle.cssGzipBytes} B gzipped (budget ${budget.bundle.cssGzipBytes})`];

  const files = Array.map(Record.toEntries(assetSizes(captured)), ([path, gzipBytes]) => {
    return `${path}: ${gzipBytes} B gzipped`;
  });

  const loads = Array.map(Record.toEntries(measured.loads), ([name, vitals]) => {
    return `${name}: lcp ${vitals.lcp} ms, cls ${vitals.cls}, ttfb ${vitals.ttfb} ms`;
  });

  const interactions = Array.map(Record.toEntries(measured.interactions), ([name, { inp }]) => {
    return `${name}: inp ${inp} ms`;
  });

  return [...bundle, ...files, ...loads, ...interactions];
};
