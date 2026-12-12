import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, pipe, type Schema, String } from 'effect';

import { configurationReferencePage, type SectionNaming } from '#src/shared/model/configuration-page.ts';

/**
 * How the fixture kit names what a configuration holds: its records' keys by the singular of the record's name, its
 * array elements by the `kind` they write.
 */
const naming: SectionNaming = {
  elementHeading: (path, element) => {
    const kind = element.properties?.kind;

    return Option.match(Option.fromUndefinedOr(kind), {
      onNone: () => {
        return `## \`${path}\``;
      },
      onSome: () => {
        return `## \`${path}\`, an entry`;
      },
    });
  },
  recordPath: (path, name) => {
    return `${path}.<${name}>`;
  },
};

/**
 * A configuration of a key, an object of its own, a record of objects and an array of two kinds of objects.
 */
const configuration: Schema.Json = {
  properties: {
    lanes: {
      patternProperties: {
        '^.*$': {
          properties: {
            source: {
              description: 'What starts the lane.',
              type: 'string',
            },
          },
          type: 'object',
        },
      },
      type: 'object',
    },
    layout: {
      properties: {
        apps: {
          description: 'Where the apps live.',
          type: 'string',
        },
      },
      type: 'object',
    },
    name: {
      description: 'The name | of it.',
      type: 'string',
    },
    targets: {
      items: {
        anyOf: [
          {
            properties: {
              kind: {
                enum: ['npm'],
              },
            },
            type: 'object',
          },
          {
            properties: {
              kind: {
                enum: ['pages'],
              },
            },
            type: 'object',
          },
        ],
      },
      type: 'array',
    },
  },
  required: ['name'],
  type: 'object',
};

describe('configurationReferencePage', () => {
  it.effect('writes a section for the top-level keys, for each object, record and array of objects below them', () => {
    return Effect.gen(function* () {
      const page = yield* configurationReferencePage({
        configuration,
        description: 'Every key of the fixture.',
        intro: 'The fixture reads a file.',
        naming,
      });

      assert.strictEqual(page.file, 'reference/configuration.mdx');
      assert.include(page.text, 'title: "Configuration"');
      assert.include(page.text, 'The fixture reads a file.');
      assert.include(page.text, '## Top-level keys');
      assert.include(page.text, '| `name` | `string` | yes | The name \\| of it. |');
      assert.include(page.text, '| `layout` | `object` | no |');
      assert.include(page.text, '## `layout`');
      assert.include(page.text, '| `apps` | `string` | no | Where the apps live. |');
      assert.include(page.text, '## `lanes.<lanes>`');
      assert.include(page.text, '| `source` | `string` | no | What starts the lane. |');
    });
  });

  it.effect("heads each alternative of an array's elements as the naming says", () => {
    return Effect.gen(function* () {
      const page = yield* configurationReferencePage({
        configuration,
        description: 'Every key of the fixture.',
        intro: 'The fixture reads a file.',
        naming,
      });

      assert.strictEqual(pipe(page.text, String.split('## `targets[]`, an entry')).length - 1, 2);
    });
  });
});
