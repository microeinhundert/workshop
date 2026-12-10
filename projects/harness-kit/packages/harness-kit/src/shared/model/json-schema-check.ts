import type { JsonSchema } from 'effect';

/**
 * The JSON Schema of a check JSON Schema cannot express, such as a glob's or a regular expression's: no constraint,
 * marked as looser than the check (`toJsonSchema` of a filter's annotations), so the schema the check ends still
 * carries its own annotations, its `description` among them, into the JSON Schema instead of losing them with the
 * check. It imports nothing at run time, since the descriptors a hook call loads use it.
 */
export const unexpressedCheck = (): readonly [JsonSchema.JsonSchema, true] => {
  return [{}, true];
};
