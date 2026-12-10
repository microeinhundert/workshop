import { Array, type Effect, Record, Ref, String, Struct } from 'effect';

import { Runner } from '#src/shared/api/runner.ts';
import type { Annotation } from '#src/shared/model/annotation.ts';

/**
 * What a run reported to its runner: its notices, warnings and annotations, its job outputs by name and its job
 * summary.
 */
export interface RunnerReport {
  readonly annotations: readonly Annotation[];
  readonly notices: readonly string[];
  readonly outputs: { readonly [Name in string]: string };
  readonly summary: string;
  readonly warnings: readonly string[];
}

/**
 * A run's report before it reported anything.
 */
export const EMPTY_REPORT: RunnerReport = {
  annotations: [],
  notices: [],
  outputs: {},
  summary: '',
  warnings: [],
};

/**
 * A change of a runner report.
 */
type ReportChange = (current: RunnerReport) => RunnerReport;

/**
 * The report with an annotation added.
 */
const annotated = (annotation: Annotation): ReportChange => {
  return (current) => {
    return Struct.evolve(current, {
      annotations: (annotations) => {
        return Array.append(annotations, annotation);
      },
    });
  };
};

/**
 * The report with a notice added, after those before it.
 */
const noticed = (message: string): ReportChange => {
  return (current) => {
    return Struct.evolve(current, {
      notices: (notices) => {
        return Array.append(notices, message);
      },
    });
  };
};

/**
 * The report with a warning added, after those before it.
 */
const warned = (message: string): ReportChange => {
  return (current) => {
    return Struct.evolve(current, {
      warnings: (warnings) => {
        return Array.append(warnings, message);
      },
    });
  };
};

/**
 * The report with a job output set.
 */
const withOutput = (name: string, value: string): ReportChange => {
  return (current) => {
    return Struct.evolve(current, {
      outputs: (outputs) => {
        return Record.set(outputs, name, value);
      },
    });
  };
};

/**
 * The report with Markdown added to its summary.
 */
const summarized = (markdown: string): ReportChange => {
  return (current) => {
    return Struct.evolve(current, {
      summary: (summary) => {
        return String.concat(summary, markdown);
      },
    });
  };
};

/**
 * A runner that hands each notice, warning, annotation, output and summary a run writes to `update` as a change of its
 * report.
 */
export const reportingRunner = (update: (change: ReportChange) => Effect.Effect<void>) => {
  return Runner.of({
    annotate: (annotation) => {
      return update(annotated(annotation));
    },
    notice: (message) => {
      return update(noticed(message));
    },
    output: (name, value) => {
      return update(withOutput(name, value));
    },
    summary: (markdown) => {
      return update(summarized(markdown));
    },
    warning: (message) => {
      return update(warned(message));
    },
  });
};

/**
 * A runner over the given state, which records every annotation, output and summary a run writes, for the case to read
 * back. The fake world of later scenario tests takes this place.
 */
export const recordedRunner = (report: Ref.Ref<RunnerReport>) => {
  return reportingRunner((change) => {
    return Ref.update(report, change);
  });
};

/**
 * A fresh, empty runner report.
 */
export const emptyReport = Ref.make(EMPTY_REPORT);
