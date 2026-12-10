import { frontMatter, type GeneratedPage, inlineCode, pageText } from '@microeinhundert/docs/shared/model/markdown.ts';
import { documentOf, type JsonRecord } from '@microeinhundert/docs/shared/model/schema-reference.ts';
import { Array, Effect, Function, Option, Record, type Schema } from 'effect';

import type { HarnessKitReference } from '#src/shared/model/harness-kit-reference.ts';
import { configBlock, objectSchema } from '#src/shared/model/reference/config-code.ts';
import { exampleValue } from '#src/shared/model/reference/example-value.ts';
import { descriptionOf, isJsonObject } from '#src/shared/model/reference/schema-example.ts';

/**
 * A JSON Schema without its own description, which the section's text already gives.
 */
const withoutDescription = (schema: Schema.Json): Schema.Json => {
  return Option.match(Option.liftPredicate(schema, isJsonObject), {
    onNone: Function.constant(schema),
    onSome: Record.remove('description'),
  });
};

/**
 * The JSON Schema `{}`, which describes nothing.
 */
const NO_KEYWORDS: JsonRecord = {};

/**
 * The required keys of the configuration, other than the given one, each with no entries, which an example of the
 * given key writes so that the kit loads it as it stands.
 */
const requiredValues = (reference: HarnessKitReference, name: string): JsonRecord => {
  const required = Array.filter(reference.configuration.keys, (key) => {
    return key.required && key.name !== name;
  });

  return Record.fromEntries(
    Array.map(required, (key) => {
      return [key.name, []];
    }),
  );
};

/**
 * One top-level key's section: whether a configuration must write it, what it is for, and a configuration that writes
 * it, every option it takes with its description as a comment.
 */
const keySection = (reference: HarnessKitReference, key: HarnessKitReference['configuration']['keys'][number]) => {
  const document = documentOf(reference.configuration.schema);

  const required = requiredValues(reference, key.name);

  const schema = objectSchema({
    // A required key the example writes without entries goes without a comment: its own section describes it.
    ...Record.map(required, Function.constant(NO_KEYWORDS)),
    [key.name]: withoutDescription(key.schema),
  });

  const value = {
    ...required,
    [key.name]: exampleValue(key.schema, document),
  };

  const description = Option.match(descriptionOf(key.schema, document), {
    onNone: Function.constant(''),
    onSome: (text) => {
      return ` ${text}`;
    },
  });

  return `## ${inlineCode(key.name)}\n\n${key.required ? 'Required.' : 'Optional.'}${description}\n\n${configBlock(
    {
      document,
      schema,
      value,
    },
    'commented',
  )}`;
};

/**
 * The configuration reference: each top-level key of the configuration with a configuration that writes it, generated
 * from the descriptions and examples of the configuration Schema the kit decodes it with.
 */
export const configurationPage = Effect.fn('configurationPage')(function* (reference: HarnessKitReference) {
  const header = yield* frontMatter('Configuration', 'Every key of harness.config.ts, with an example of each option, generated from the configuration Schema the kit decodes it with.');

  const keys = Array.map(reference.configuration.keys, (key) => {
    return keySection(reference, key);
  });

  const intro = `A configuration is the default export of ${inlineCode('harness.config.ts')} (typed by ${inlineCode('defineConfig')}) or the content of ${inlineCode('harness.config.json')}. The kit decodes it and refuses any other key. Each example below writes one key with every option it takes; a comment above an option says what it does, and an option a configuration may leave out says what holds without it.`;

  const page: GeneratedPage = {
    file: 'reference/configuration.mdx',
    text: pageText(header, [intro, ...keys]),
  };

  return page;
});
