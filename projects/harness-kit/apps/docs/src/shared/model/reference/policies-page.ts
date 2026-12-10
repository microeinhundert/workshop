import { encodeJson, frontMatter, type GeneratedPage, inlineCode, pageText, table } from '@microeinhundert/docs/shared/model/markdown.ts';
import { documentOf, keywordsOf } from '@microeinhundert/docs/shared/model/schema-reference.ts';
import { Array, Effect, Function, Option, pipe, Record, Result } from 'effect';

import type { HarnessKitReference, ReferencePolicy } from '#src/shared/model/harness-kit-reference.ts';
import { policyEntriesBlock } from '#src/shared/model/reference/config-code.ts';
import { exampleValue } from '#src/shared/model/reference/example-value.ts';
import { optionsTable } from '#src/shared/model/reference/option-tables.ts';
import { POLICY_AREAS, type PolicyArea } from '#src/shared/model/reference/policy-areas.ts';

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
 * The reference folder's subfolder of the built-in Policies, one page each.
 */
export const POLICIES_FOLDER = 'reference/policies';

/**
 * The URL of a built-in Policy's reference page, below `/docs/`.
 */
export const policyReferenceUrl = (name: string) => {
  return `${POLICIES_FOLDER}/${name}`;
};

/**
 * The area that holds a built-in Policy, none for one no area holds.
 */
const areaOf = (areas: readonly PolicyArea[], name: string) => {
  return Array.findFirst(areas, (area) => {
    return Array.contains(area.policies, name);
  });
};

/**
 * What a built-in Policy's page says of it in its description: what its area guards against, when an area holds it.
 */
const policyDescription = (name: string, area: Option.Option<PolicyArea>) => {
  return Option.match(area, {
    onNone: Function.constant(`The built-in Policy ${name}: its defaults, its options and a configuration that writes it.`),
    onSome: ({ guards }) => {
      return `The built-in Policy ${name}, against ${guards}: its defaults, its options and a configuration that writes it.`;
    },
  });
};

/**
 * The line that sends the reader to the guide of a Policy's area, none for a Policy no area holds.
 */
const guideLine = (area: Option.Option<PolicyArea>): readonly string[] => {
  return Option.match(area, {
    onNone: Function.constant([]),
    onSome: ({ guide, title }) => {
      return [`To learn what it guards against and see it at work, read the guide: [${title}](/docs/${guide}).`];
    },
  });
};

/**
 * A built-in Policy's defaults as a table: whether it runs without an entry, its fail mode, its timeout, and the hook
 * events, tools and agent types it runs for.
 */
const defaultsTable = (policy: ReferencePolicy) => {
  return table(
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
};

/**
 * One built-in Policy's page: where its guide is, its defaults as a table, its options as a table with their types,
 * defaults and descriptions (`optionsTable`), then a configuration that writes it with an example of every option.
 */
const policyPage = Effect.fn('policyPage')(function* (reference: HarnessKitReference, areas: readonly PolicyArea[], policy: ReferencePolicy) {
  const area = areaOf(areas, policy.name);
  const header = yield* frontMatter(policy.name, policyDescription(policy.name, area));

  const entry = policyEntriesBlock(
    reference,
    {
      entries: [policyEntry(policy)],
      options: policy.options,
    },
    'omitted',
  );

  const options = Option.getOrElse(optionsTable(policy), Function.constant('It takes no options.'));

  const page: GeneratedPage = {
    file: `${POLICIES_FOLDER}/${policy.name}.mdx`,
    text: pageText(header, [...guideLine(area), '## Defaults', defaultsTable(policy), '## Options', options, '## Example', 'A configuration that writes every option, a comment above each:', entry]),
  };

  return page;
});

/**
 * An area as the index and the sidebar list it: its title and the Policies of the kit it holds, in its order.
 */
interface ListedArea {
  readonly policies: readonly ReferencePolicy[];
  readonly title: string;
}

/**
 * The Policies of the kit an area holds, in the area's order.
 */
const heldPolicies = (reference: HarnessKitReference, area: PolicyArea) => {
  return Array.getSomes(
    Array.map(area.policies, (name) => {
      return Array.findFirst(reference.policies, (policy) => {
        return policy.name === name;
      });
    }),
  );
};

/**
 * The areas the index and the sidebar list the Policies under: each area that holds a Policy of the kit, with only
 * those, then "Other" for the Policies no area holds.
 */
const listedAreas = (reference: HarnessKitReference, areas: readonly PolicyArea[]): readonly ListedArea[] => {
  const held = Array.filterMap(areas, (area) => {
    const policies = heldPolicies(reference, area);

    if (Array.isReadonlyArrayEmpty(policies)) {
      return Result.failVoid;
    }

    return Result.succeed({
      policies,
      title: area.title,
    });
  });

  const other = Array.filter(reference.policies, (policy) => {
    return Option.isNone(areaOf(areas, policy.name));
  });

  if (Array.isReadonlyArrayEmpty(other)) {
    return held;
  }

  return [
    ...held,
    {
      policies: other,
      title: 'Other',
    },
  ];
};

/**
 * One row of the index: a Policy linked to its page, its area and whether it runs without an entry.
 */
const indexRow = (area: ListedArea) => {
  return (policy: ReferencePolicy) => {
    return [`[${inlineCode(policy.name)}](/docs/${policyReferenceUrl(policy.name)})`, area.title, onByDefault(policy)];
  };
};

/**
 * The index of the built-in Policies: what an entry is, then each area's Policies with whether they run without an
 * entry, each linked to its page.
 */
const policiesIndex = Effect.fn('policiesIndex')(function* (listed: readonly ListedArea[]) {
  const header = yield* frontMatter('All built-in Policies', "Every constructor a configuration entry's use names, by area, each with a page of its defaults and options.");

  const intro = `An entry ${inlineCode('{ use, id, options, failMode?, timeoutMillis? }')} builds a Policy with the constructor ${inlineCode('use')} names. Each Policy's page gives the defaults that hold for an entry with no options (${inlineCode('failMode')} and ${inlineCode('timeoutMillis')} override the fail mode and timeout), its options, and a configuration that writes every option with a comment above it.`;

  const rows = Array.flatMap(listed, (area) => {
    return Array.map(area.policies, indexRow(area));
  });

  const page: GeneratedPage = {
    file: `${POLICIES_FOLDER}/index.mdx`,
    text: pageText(header, [intro, table(['Policy', 'Area', 'On by default'], rows)]),
  };

  return page;
});

/**
 * The sidebar's entries of the built-in Policies: the index, then each area's title as a separator over its Policies.
 */
const sidebarEntries = (listed: readonly ListedArea[]) => {
  return [
    'index',
    ...Array.flatMap(listed, (area) => {
      return [
        `---${area.title}---`,
        ...Array.map(area.policies, (policy) => {
          return policy.name;
        }),
      ];
    }),
  ];
};

/**
 * The built-in Policies reference: an index, then one page for every constructor an entry's `use` can name, with its
 * defaults, its options and a configuration that writes it, and the folder's `meta.json`, which lists the pages by
 * area.
 */
export const policiesPages = Effect.fn('policiesPages')(function* (reference: HarnessKitReference, areas: readonly PolicyArea[] = POLICY_AREAS) {
  const listed = listedAreas(reference, areas);
  const index = yield* policiesIndex(listed);

  const pages = yield* Effect.forEach(
    reference.policies,
    (policy) => {
      return policyPage(reference, areas, policy);
    },
    {
      concurrency: 1,
    },
  );

  const meta = yield* encodeJson({
    pages: sidebarEntries(listed),
    title: 'Built-in Policies',
  });

  const metaPage: GeneratedPage = {
    file: `${POLICIES_FOLDER}/meta.json`,
    text: `${meta}\n`,
  };

  return [index, ...pages, metaPage];
});
