import { frontMatter, type GeneratedPage, inlineCode, pageText, table } from '@microeinhundert/docs/shared/model/markdown.ts';
import { Array, Effect, Function, Option, pipe, Record } from 'effect';

import type { HarnessKitReference, ReferencePolicy } from '#src/shared/model/harness-kit-reference.ts';
import { policyEntriesBlock } from '#src/shared/model/reference/config-code.ts';
import { exampleValue } from '#src/shared/model/reference/example-value.ts';
import { optionsTable } from '#src/shared/model/reference/option-tables.ts';
import { documentOf, keywordsOf } from '#src/shared/model/reference/schema-example.ts';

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
 * An entry of a configuration that configures a built-in Policy: its name, its id (the one it is on by default under,
 * or its name) and an example of every option it takes, none for a Policy without options.
 */
const policyEntry = (policy: ReferencePolicy) => {
  const id = policy.defaultId ?? policy.name;
  const listed = Record.size(keywordsOf(policy.options).properties ?? {}) > 0;

  if (!listed) {
    return {
      id,
      use: policy.name,
    };
  }

  return {
    id,
    options: exampleValue(policy.options, documentOf(policy.options)),
    use: policy.name,
  };
};

/**
 * One built-in Policy's section: its defaults as a table, its options as a table with their types, defaults and
 * descriptions (`optionsTable`), then a configuration that writes it with an example of every option.
 */
const policySection = (reference: HarnessKitReference, policy: ReferencePolicy) => {
  const entry = policyEntriesBlock(
    reference,
    {
      entries: [policyEntry(policy)],
      options: policy.options,
    },
    'omitted',
  );

  const optionRows = Option.match(optionsTable(policy), {
    onNone: Function.constant('It takes no options.\n\n'),
    onSome: (rows) => {
      return `Options:\n\n${rows}\n\n`;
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

  return `## ${inlineCode(policy.name)}\n\n${defaults}\n\n${optionRows}A configuration that writes it:\n\n${entry}`;
};

/**
 * The built-in Policies reference: every constructor an entry's `use` can name, with its defaults, its options and a
 * configuration that writes it.
 */
export const policiesPage = Effect.fn('policiesPage')(function* (reference: HarnessKitReference) {
  const header = yield* frontMatter('Built-in Policies', "Every constructor a configuration entry's use names, generated from the kit's constructors with their defaults and options.");

  const sections = Array.map(reference.policies, (policy) => {
    return policySection(reference, policy);
  });

  const intro = `An entry ${inlineCode('{ use, id, options, failMode?, timeoutMillis? }')} builds a Policy with the constructor ${inlineCode('use')} names. The defaults below hold for an entry with no options; ${inlineCode('failMode')} and ${inlineCode('timeoutMillis')} override the fail mode and timeout. Each example writes every option the Policy takes, a comment above it saying what it does; an option an entry may leave out says what holds without it.`;

  const page: GeneratedPage = {
    file: 'reference/policies.mdx',
    text: pageText(header, [intro, ...sections]),
  };

  return page;
});
