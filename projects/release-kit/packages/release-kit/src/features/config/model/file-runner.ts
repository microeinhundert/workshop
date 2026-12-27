import { Array, Option, Order, pipe, Predicate, Schema, String } from 'effect';

import type { ReleaseFile } from '#src/features/config/model/release-files.ts';

/**
 * The labels of a runner, all of which it has.
 */
export const RunnerLabelsSchema = Schema.Array(Schema.NonEmptyString).check(Schema.isNonEmpty());

/**
 * The labels of a runner.
 */
export type RunnerLabels = typeof RunnerLabelsSchema.Type;

/**
 * The labels GitHub gives a Windows runner: those of its hosted ones (`windows-latest`, `windows-2025`,
 * `windows-11-arm`), and the `Windows` of a self-hosted one. A label such as `windows-cross` is somebody's own, and may
 * name a runner that builds for Windows on another system.
 */
const WINDOWS_LABEL = /^windows(?:-(?:latest|\d.*))?$/iu;

/**
 * The labels of the runner a release file is built on in a job of its own; none for a file the workflow's build job or
 * a person builds.
 */
export const runnerOf = ({ builder }: ReleaseFile): Option.Option<RunnerLabels> => {
  if (Predicate.isUndefined(builder) || builder === 'person') {
    return Option.none();
  }

  return Option.some(Array.ensure(builder.runsOn));
};

/**
 * The labels of a runner as GitHub tells runners apart: a runner has all of them whatever their order, and upper and
 * lower case are one.
 */
export const comparableLabels = (labels: RunnerLabels) => {
  return pipe(labels, Array.map(String.toLowerCase), Array.dedupe, Array.sort(Order.String));
};

/**
 * The first label that names a Windows runner, on which release-kit does not run; none where no label does.
 */
export const windowsLabel = (labels: RunnerLabels) => {
  return Array.findFirst(labels, (label) => {
    return WINDOWS_LABEL.test(label);
  });
};
