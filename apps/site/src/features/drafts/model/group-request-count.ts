import { Schema } from 'effect';

/**
 * Most images one request adds to a group, bounding the paid BFL submissions per request ID.
 */
export const MAX_GROUP_REQUEST_COUNT = 50;

/**
 * How many images a group request adds: a whole number from one to the request limit.
 */
export const GroupRequestCountSchema = Schema.Int.check(
  Schema.isBetween({
    maximum: MAX_GROUP_REQUEST_COUNT,
    minimum: 1,
  }),
);
