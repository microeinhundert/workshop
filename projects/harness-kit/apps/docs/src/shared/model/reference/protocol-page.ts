import { codeBlock, frontMatter, type GeneratedPage, inlineCode, pageText } from '@microeinhundert/docs/shared/model/markdown.ts';
import { documentOf } from '@microeinhundert/docs/shared/model/schema-reference.ts';
import { Array, Effect, Record, type Schema } from 'effect';

import type { HarnessKitReference } from '#src/shared/model/harness-kit-reference.ts';
import { commentedCode } from '#src/shared/model/reference/commented-code.ts';
import { exampleValue } from '#src/shared/model/reference/example-value.ts';

/**
 * The heading of an operation's section: its contract and its name, unique on the page although several contracts
 * name an operation alike.
 */
export const operationHeading = (contract: string, operation: string) => {
  return `${contract} ${operation}`;
};

/**
 * An example of a message as a code block of JSON with comments, each field's description above it, built from the
 * message's standalone JSON Schema.
 */
export const messageBlock = (schema: Schema.Json) => {
  const document = documentOf(schema);

  return codeBlock(
    'jsonc',
    commentedCode(
      {
        document,
        schema,
        value: exampleValue(schema, document),
      },
      {
        absent: 'omitted',
        language: 'jsonc',
      },
    ),
  );
};

/**
 * One contract's section: an example request and response of each of its operations.
 */
const contractSection = (contract: string, operations: HarnessKitReference['protocol']['contracts'][string]) => {
  const sections = Array.map(Record.toEntries(operations), ([name, messages]) => {
    return `### ${operationHeading(contract, name)}\n\n${inlineCode(`<executable> ${name}`)} reads the request on standard input and, exiting with 0, prints the response.\n\nRequest:\n\n${messageBlock(messages.request)}\n\nResponse:\n\n${messageBlock(messages.response)}`;
  });

  return Array.join([`## Contract ${inlineCode(contract)}`, ...sections], '\n\n');
};

/**
 * The protocol reference: an example of each message the protocol's JSON Schemas describe, the refusal and each
 * operation's request and response by its contract, every field with its description as a comment.
 */
export const protocolPage = Effect.fn('protocolPage')(function* (reference: HarnessKitReference) {
  const header = yield* frontMatter('Protocol', 'The messages external Policies and adapters exchange with the kit, with an example of each field, generated from the JSON Schemas harness-kit protocol schema prints.');

  const contracts = Array.map(Record.toEntries(reference.protocol.contracts), ([contract, operations]) => {
    return contractSection(contract, operations);
  });

  const intro = `An external Policy or adapter is an executable the kit runs as ${inlineCode('<executable> <operation>')}, with one JSON object on standard input and one on standard output; every message carries ${inlineCode(`"protocol": ${reference.protocol.protocol}`)}. Each example below is a message with every field filled in, a comment above a field saying what it holds; the messages themselves are plain JSON, without comments. ${inlineCode('harness-kit protocol schema')} prints the JSON Schema of each message (draft 2020-12), for a validator or a code generator.`;

  const page: GeneratedPage = {
    file: 'reference/protocol.mdx',
    text: pageText(header, [intro, `## Refusal\n\nWhat an executable that exits with 1 prints: the remote refused the operation.\n\n${messageBlock(reference.protocol.refusal)}`, ...contracts]),
  };

  return page;
});
