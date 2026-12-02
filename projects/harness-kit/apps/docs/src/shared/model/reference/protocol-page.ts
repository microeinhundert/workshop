import { frontMatter, type GeneratedPage, inlineCode, jsonBlock, pageText } from '@microeinhundert/docs/shared/model/markdown.ts';
import { Array, Effect, Record } from 'effect';

import type { HarnessKitReference } from '#src/shared/model/harness-kit-reference.ts';
import { type SharedDefinitions, sharedDefinitions } from '#src/shared/model/reference/protocol-definitions.ts';

/**
 * The heading of an operation's section: its contract and its name, unique on the page although several contracts
 * name an operation alike.
 */
export const operationHeading = (contract: string, operation: string) => {
  return `${contract} ${operation}`;
};

/**
 * One contract's section: the request and response of each of its operations.
 */
const contractSection = Effect.fn('contractSection')(function* (shared: SharedDefinitions, contract: string, operations: HarnessKitReference['protocol']['contracts'][string]) {
  const sections = yield* Effect.forEach(
    Record.toEntries(operations),
    Effect.fnUntraced(function* ([name, messages]) {
      const request = yield* jsonBlock(shared.share(messages.request));
      const response = yield* jsonBlock(shared.share(messages.response));

      return `### ${operationHeading(contract, name)}\n\n${inlineCode(`<executable> ${name}`)} reads the request on standard input and, exiting with 0, prints the response.\n\nRequest:\n\n${request}\n\nResponse:\n\n${response}`;
    }),
    {
      concurrency: 1,
    },
  );

  return Array.join([`## Contract ${inlineCode(contract)}`, ...sections], '\n\n');
});

/**
 * Every JSON Schema of the protocol: the refusal's and the request's and response's of each operation.
 */
const protocolMessages = (protocol: HarnessKitReference['protocol']) => {
  return [
    protocol.refusal,
    ...Array.flatMap(Record.values(protocol.contracts), (operations) => {
      return Array.flatMap(Record.values(operations), ({ request, response }) => {
        return [request, response];
      });
    }),
  ];
};

/**
 * The section of the definitions the operations' Schemas share, each once under its name.
 */
const definitionsSection = Effect.fn('definitionsSection')(function* (shared: SharedDefinitions) {
  const definitions = yield* Effect.forEach(
    shared.definitions,
    Effect.fnUntraced(function* ([name, schema]) {
      const block = yield* jsonBlock(schema);

      return `### ${inlineCode(name)}\n\n${block}`;
    }),
    {
      concurrency: 1,
    },
  );

  return Array.join(
    [
      `## Definitions\n\nThe shapes several messages share, each written once: a Schema above that holds ${inlineCode('{ "$ref": "#/$defs/<name>" }')} holds the definition of that name. ${inlineCode('harness-kit protocol schema')} prints each message standing alone, with the definitions it uses in its own ${inlineCode('$defs')}.`,
      ...definitions,
    ],
    '\n\n',
  );
});

/**
 * The protocol reference: the JSON Schemas `harness-kit protocol schema` prints, the refusal and each operation by its
 * contract, with the definitions they share written once at the end instead of in every Schema that uses them.
 */
export const protocolPage = Effect.fn('protocolPage')(function* (reference: HarnessKitReference) {
  const header = yield* frontMatter('Protocol', 'The messages external Policies and adapters exchange with the kit, generated from the JSON Schemas harness-kit protocol schema prints.');
  const shared = yield* sharedDefinitions(protocolMessages(reference.protocol));
  const refusal = yield* jsonBlock(shared.share(reference.protocol.refusal));

  const contracts = yield* Effect.forEach(
    Record.toEntries(reference.protocol.contracts),
    ([contract, operations]) => {
      return contractSection(shared, contract, operations);
    },
    {
      concurrency: 1,
    },
  );

  const definitions = yield* definitionsSection(shared);

  const intro = `An external Policy or adapter is an executable the kit runs as ${inlineCode('<executable> <operation>')}, with one JSON object on standard input and one on standard output; every message carries ${inlineCode(`"protocol": ${reference.protocol.protocol}`)}. ${inlineCode('harness-kit protocol schema')} prints these Schemas, each a JSON Schema of draft 2020-12.`;

  const page: GeneratedPage = {
    file: 'reference/protocol.mdx',
    text: pageText(header, [intro, `## Refusal\n\nWhat an executable that exits with 1 prints: the remote refused the operation.\n\n${refusal}`, ...contracts, definitions]),
  };

  return page;
});
