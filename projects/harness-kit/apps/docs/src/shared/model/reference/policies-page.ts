import { frontMatter, type GeneratedPage, inlineCode, jsonBlock, pageText, table } from '@microeinhundert/docs/shared/model/markdown.ts';
import { Array, Effect, Function, Option, pipe } from 'effect';

import type { HarnessKitReference, ReferencePolicy } from '#src/shared/model/harness-kit-reference.ts';
import { optionsTable } from '#src/shared/model/reference/option-tables.ts';

/**
 * A list of a built-in Policy's rule as inline code, or what stands in for it when the rule has none.
 */
const listCell = (list: null | readonly string[], none: string) => {
  return pipe(
    Option.fromNullishOr(list),
    Option.map((items) => {
      return Array.join(Array.map(items, inlineCode), ', ');
    }),
    Option.getOrElse(Function.constant(none)),
  );
};

/**
 * Whether a built-in Policy is on without an entry, and under which id.
 */
const onByDefault = (policy: ReferencePolicy) => {
  return pipe(
    Option.fromNullishOr(policy.defaultId),
    Option.map((id) => {
      return `yes, as ${inlineCode(id)}`;
    }),
    Option.getOrElse(Function.constant('no: an entry turns it on')),
  );
};

/**
 * One built-in Policy's section: its defaults as a table, its options as a table with their types, defaults and
 * descriptions (`optionsTable`), then the JSON Schema of its options.
 */
const policySection = Effect.fn('policySection')(function* (policy: ReferencePolicy) {
  const options = yield* jsonBlock(policy.options);

  const optionRows = Option.match(optionsTable(policy), {
    onNone: Function.constant(''),
    onSome: (rows) => {
      return `${rows}\n\n`;
    },
  });

  const defaults = table(
    ['Default', 'Value'],
    [
      ['On by default', onByDefault(policy)],
      ['Fail mode', inlineCode(policy.failMode)],
      ['Timeout', `${policy.timeoutMillis} ms`],
      ['Events', listCell(policy.events, 'set by its options')],
      ['Tools', listCell(policy.tools, 'every tool, or as its options set')],
      ['Agent types', listCell(policy.agentTypes, 'every agent, or as its options set')],
    ],
  );

  return `## ${inlineCode(policy.name)}\n\n${inlineCode(`{ use: '${policy.name}', id: '…', options: { … } }`)}\n\n${defaults}\n\nOptions:\n\n${optionRows}JSON Schema of the options:\n\n${options}`;
});

/**
 * The built-in Policies reference: every constructor an entry's `use` can name, with its defaults and the JSON Schema
 * of its options.
 */
export const policiesPage = Effect.fn('policiesPage')(function* (reference: HarnessKitReference) {
  const header = yield* frontMatter('Built-in Policies', "Every constructor a configuration entry's use names, generated from the kit's constructors with their defaults and options.");

  const sections = yield* Effect.forEach(reference.policies, policySection, {
    concurrency: 1,
  });

  const intro = `An entry ${inlineCode('{ use, id, options, failMode?, timeoutMillis? }')} builds a Policy with the constructor ${inlineCode('use')} names. The defaults below hold for an entry with no options; ${inlineCode('failMode')} and ${inlineCode('timeoutMillis')} override the fail mode and timeout.`;

  const page: GeneratedPage = {
    file: 'reference/policies.mdx',
    text: pageText(header, [intro, ...sections]),
  };

  return page;
});
