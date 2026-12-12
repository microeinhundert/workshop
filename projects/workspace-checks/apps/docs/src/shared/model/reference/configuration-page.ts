import { configurationReferencePage, type Keywords, propertiesOf, type SectionNaming } from '@microeinhundert/docs/generators';
import { Effect, Function, Option, Record } from 'effect';

import type { WorkspaceChecksReference } from '#src/shared/model/workspace-checks-reference.ts';

/**
 * What an alternative of an array's elements is, by the key only it has: an entry names a constructor with `use`, a
 * Check written in code has its `run`; none for any other.
 */
const alternativeLabel = (node: Keywords) => {
  const keys = propertiesOf(node);

  if (Record.has(keys, 'use')) {
    return Option.some('an entry');
  }

  if (Record.has(keys, 'run')) {
    return Option.some('a Check written in code');
  }

  return Option.none();
};

/**
 * How workspace-checks's sections are named: a record's values as `<name>`, an alternative of an array's elements
 * saying which it is where the elements are of more than one kind (`checks[]`, an entry or a Check written in code).
 */
const naming: SectionNaming = {
  elementHeading: (path, element) => {
    const label = Option.match(alternativeLabel(element), {
      onNone: Function.constant(''),
      onSome: (text) => {
        return `, ${text}`;
      },
    });

    return `## \`${path}\`${label}`;
  },
  recordPath: (path) => {
    return `${path}.<name>`;
  },
};

/**
 * The configuration reference: every key of `workspace-checks.config.ts` with its type, whether it is required and its
 * description, generated from the JSON Schema of the Schema workspace-checks decodes the file with.
 */
export const configurationPage = Effect.fn('configurationPage')(function* (reference: WorkspaceChecksReference) {
  return yield* configurationReferencePage({
    configuration: reference.configuration,
    description: 'Every key of workspace-checks.config.ts, generated from the Schema workspace-checks decodes it with.',
    intro:
      '`workspace-checks.config.ts` default-exports `defineConfig({ … })` from `@microeinhundert/workspace-checks`; `workspace-checks.config.json` holds the same object. Every command decodes it and refuses a key this page does not list. The options of each entry depend on the constructor its `use` names: see [Built-in Checks](/docs/reference/checks).',
    naming,
  });
});
