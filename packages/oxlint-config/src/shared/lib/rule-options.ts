import { Function, Option, Schema } from 'effect';
import type { Options } from 'vite-plus/lint/plugins';

/**
 * Reads the option object of a rule (`context.options[0]`), which its JSON schema has already validated, as the
 * `Schema` describes it: the decoded options, or the defaults where the rule is configured without options or the option
 * is not what the schema describes. Call it once at module level and apply the result to `context.options[0]`; a key the
 * option leaves out stays absent unless the defaults give it (describe the keys with `Schema.optionalKey`).
 */
export const ruleOptions = <Described extends Schema.Decoder<unknown>>(schema: Described, defaults: Described['Type']): ((option: Options[number] | undefined) => Described['Type']) => {
  const decode = Schema.decodeUnknownOption(schema);

  return (option) => {
    return Option.getOrElse(decode(option), Function.constant(defaults));
  };
};
