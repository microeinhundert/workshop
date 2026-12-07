import { Array, DateTime, pipe, Schema, String } from 'effect';

import type { GateName } from '#src/features/gate/model/gate.ts';
import { DigitsNumberSchema } from '#src/shared/model/digits-number.ts';
import { PidSchema } from '#src/shared/model/pid.ts';

/**
 * The id of a gate run, which names its files and the lock it holds: the gate's name, the time it started and its
 * runner's process id (`test.20261130T205137123.4242`).
 */
export const RunIdSchema = Schema.NonEmptyString.pipe(Schema.brand('RunId'));

/**
 * The id of a gate run.
 */
export type RunId = typeof RunIdSchema.Type;

/**
 * Reads a process id as a run id or a state file writes it; none for any other text.
 */
const decodePid = Schema.decodeOption(DigitsNumberSchema.pipe(Schema.decodeTo(PidSchema)));

/**
 * Reads a process id; none for any other text.
 */
export const pidOf = (text: string) => {
  return decodePid(String.trim(text));
};

/**
 * The time a run started, in UTC to the millisecond, as its id writes it (`20261130T205137123`).
 */
const stampOf = (now: DateTime.Utc) => {
  return pipe(DateTime.formatIso(now), String.slice(0, 23), String.replaceAll(/[-:.]/gu, ''));
};

/**
 * The id of a run: the gate's name, the time it started and its runner's process id, so two runs of one gate never
 * share their files.
 */
export const runIdOf = (name: GateName, now: DateTime.Utc, pid: number) => {
  return RunIdSchema.make(`${name}.${stampOf(now)}.${pid}`);
};

/**
 * The process id of a run's runner, the last part of its id; none for an id the kit did not make.
 */
export const runnerPidOf = (runId: RunId) => {
  return pidOf(Array.lastNonEmpty(String.split(runId, '.')));
};

/**
 * The suffix of a run's finish record.
 */
export const RECORD_SUFFIX = '.exit';

/**
 * Reads a run id; none for an empty text.
 */
const decodeRunId = Schema.decodeOption(RunIdSchema);

/**
 * The run id a record's file name or a bare run id names (`test.20261130T205137123.4242.exit` or
 * `test.20261130T205137123.4242`); none for an empty name.
 */
export const runIdOfRecord = (name: string) => {
  return pipe(name, String.replace(/\.exit$/u, ''), decodeRunId);
};
