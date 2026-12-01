import { Array, Effect, Record } from 'effect';

import type { HarnessKitReference } from '#src/shared/model/harness-kit-reference.ts';
import { frontMatter, type GeneratedPage, inlineCode, jsonBlock, pageText } from '#src/shared/model/markdown.ts';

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
const contractSection = Effect.fn('contractSection')(function* (contract: string, operations: HarnessKitReference['protocol']['contracts'][string]) {
  const sections = yield* Effect.forEach(
    Record.toEntries(operations),
    Effect.fnUntraced(function* ([name, messages]) {
      const request = yield* jsonBlock(messages.request);
      const response = yield* jsonBlock(messages.response);

      return `### ${operationHeading(contract, name)}\n\n${inlineCode(`<executable> ${name}`)} reads the request on standard input and, exiting with 0, prints the response.\n\nRequest:\n\n${request}\n\nResponse:\n\n${response}`;
    }),
    {
      concurrency: 1,
    },
  );

  return Array.join([`## Contract ${inlineCode(contract)}`, ...sections], '\n\n');
});

/**
 * The protocol reference: the JSON Schemas `harness-kit protocol schema` prints, the refusal and each operation by its
 * contract.
 */
export const protocolPage = Effect.fn('protocolPage')(function* (reference: HarnessKitReference) {
  const header = yield* frontMatter('Protocol', 'The messages external Policies and adapters exchange with the kit, generated from the JSON Schemas harness-kit protocol schema prints.');
  const refusal = yield* jsonBlock(reference.protocol.refusal);

  const contracts = yield* Effect.forEach(
    Record.toEntries(reference.protocol.contracts),
    ([contract, operations]) => {
      return contractSection(contract, operations);
    },
    {
      concurrency: 1,
    },
  );

  const intro = `An external Policy or adapter is an executable the kit runs as ${inlineCode('<executable> <operation>')}, with one JSON object on standard input and one on standard output; every message carries ${inlineCode(`"protocol": ${reference.protocol.protocol}`)}. ${inlineCode('harness-kit protocol schema')} prints these Schemas.`;

  const page: GeneratedPage = {
    file: 'reference/protocol.mdx',
    text: pageText(header, [intro, `## Refusal\n\nWhat an executable that exits with 1 prints: the remote refused the operation.\n\n${refusal}`, ...contracts]),
  };

  return page;
});
