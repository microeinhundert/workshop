import { frontMatter, type GeneratedPage, inlineCode, jsonBlock, pageText } from '@microeinhundert/docs/shared/model/markdown.ts';
import { Effect } from 'effect';

import type { HarnessKitReference } from '#src/shared/model/harness-kit-reference.ts';

/**
 * The configuration reference: each top-level key of the configuration's Schema with its JSON Schema, then the whole
 * Schema with the definitions the keys refer to.
 */
export const configurationPage = Effect.fn('configurationPage')(function* (reference: HarnessKitReference) {
  const header = yield* frontMatter('Configuration', 'Every key of harness.config.ts, generated from the JSON Schema of the configuration Schema the kit decodes it with.');

  const keys = yield* Effect.forEach(
    reference.configuration.keys,
    Effect.fnUntraced(function* (key) {
      const schema = yield* jsonBlock(key.schema);

      return `## ${inlineCode(key.name)}\n\n${key.required ? 'Required.' : 'Optional.'}\n\n${schema}`;
    }),
    {
      concurrency: 1,
    },
  );

  const whole = yield* jsonBlock(reference.configuration.schema);

  const intro = `A configuration is the default export of ${inlineCode('harness.config.ts')} (typed by ${inlineCode('defineConfig')}) or the content of ${inlineCode('harness.config.json')}. The kit decodes it with this Schema and refuses any other key.`;

  const page: GeneratedPage = {
    file: 'reference/configuration.mdx',
    text: pageText(header, [intro, ...keys, `## The whole Schema\n\n${whole}`]),
  };

  return page;
});
