import { Schema } from 'effect';

/**
 * The id of a job at the fake BFL, such as `fake-job-1`, which the Site polls the job's status by.
 */
export const FakeJobIdSchema = Schema.String.pipe(Schema.brand('FakeJobId'));

/**
 * The id of a job at the fake BFL.
 */
export type FakeJobId = typeof FakeJobIdSchema.Type;
