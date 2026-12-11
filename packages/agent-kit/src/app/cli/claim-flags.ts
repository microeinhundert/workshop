import { Duration, Schema } from 'effect';
import { Flag } from 'effect/cli';

import { DEFAULT_TTL, TtlMinutesSchema } from '#src/features/claim/model/claim-records.ts';

/**
 * An issue's number: a positive integer.
 */
const IssueNumberSchema = Schema.Int.check(Schema.isGreaterThan(0));

/**
 * `--issue`: the number of the issue.
 */
export const issueFlag = Flag.Int('issue').pipe(Flag.withSchema(IssueNumberSchema), Flag.withDescription('The number of the issue, a positive integer'));

/**
 * `--run`: the id of the run that claims or works the issue.
 */
export const runFlag = Flag.String('run').pipe(Flag.withSchema(Schema.NonEmptyString), Flag.withDescription('The id of the run, which names its claims; not empty'));

/**
 * `--ttl-minutes`: how long a claim is live.
 */
export const ttlMinutesFlag = Flag.Int('ttl-minutes').pipe(Flag.withSchema(TtlMinutesSchema), Flag.withDefault(Duration.toMinutes(DEFAULT_TTL)), Flag.withDescription('How many minutes the claim is live, from 5 to 720'));
