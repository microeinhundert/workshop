import { Function, Option, Result, Schema } from 'effect';
import type { Options } from 'vite-plus/lint/plugins';

/**
 * Reads the option object of a rule (`context.options[0]`), which its JSON schema has already validated, as the
 * `Schema` describes it. Each key of the schema carries its own default (`Schema.withDecodingDefaultKey`), so a key the
 * option leaves out is filled while decoding and the caller applies no `?? x` afterwards. The object decodes as a
 * whole: a rule configured without options, or an option with any key the schema does not describe, gives the defaults
 * of every key (the schema decoded from `{}`), also for the keys that were well-formed. Call it once at module level
 * and apply the result to `context.options[0]`; a schema with a key that has no default fails at module load, with the
 * schema error that names the key.
 */
export const ruleOptions = <Described extends Schema.Decoder<unknown>>(schema: Described): ((option: Options[number] | undefined) => Described['Type']) => {
  const decode = Schema.decodeUnknownOption(schema);
  const decodeEmpty = Schema.decodeResult(schema);
  const defaults = Result.getOrThrow(decodeEmpty({}));

  return (option) => {
    return Option.getOrElse(decode(option), Function.constant(defaults));
  };
};
