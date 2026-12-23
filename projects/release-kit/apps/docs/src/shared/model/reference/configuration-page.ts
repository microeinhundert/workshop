import { configurationReferencePage, type Keywords, propertiesOf, type SectionNaming } from '@microeinhundert/docs/generators';
import { Array, Effect, Inspectable, Option, pipe, Record, String } from 'effect';

import type { ReleaseKitReference } from '#src/shared/model/release-kit-reference.ts';

/**
 * The kind an alternative of a target names, as its `kind` literal; none for an alternative without one.
 */
const kindOf = (node: Keywords) => {
  return pipe(
    Record.get(propertiesOf(node), 'kind'),
    Option.flatMap((kind) => {
      return Array.head(kind.enum ?? []);
    }),
  );
};

/**
 * How release-kit's sections are named: a record's key by the record's name without its plural `s` (`lanes` →
 * `lanes.<lane>`), an alternative of an array's elements by its `kind` where it has one (`targets[]`).
 */
const naming: SectionNaming = {
  elementHeading: (path, element) => {
    return Option.match(kindOf(element), {
      onNone: () => {
        return `## \`${path}\``;
      },
      onSome: (kind) => {
        // No whitespace in the JSON of a kind that is no text: a heading ends with its line.
        return `## \`${path}\` with \`kind: '${Inspectable.toStringUnknown(kind, 0)}'\``;
      },
    });
  },
  recordPath: (path, name) => {
    return `${path}.<${pipe(name, String.replace(/s$/u, ''))}>`;
  },
};

/**
 * The configuration reference: every key of `release.config.ts` with its type, whether it is required and its
 * description, generated from the JSON Schema of the Schema release-kit decodes the file with.
 */
export const configurationPage = Effect.fn('configurationPage')(function* (reference: ReleaseKitReference) {
  return yield* configurationReferencePage({
    configuration: reference.configuration,
    description: 'Every key of release.config.ts, generated from the Schema release-kit decodes it with.',
    intro:
      "A Project's `release.config.ts` default-exports `defineConfig({ … })` from `@microeinhundert/release-kit`. Every command decodes it and refuses a key this page does not list, then checks the keys against each other (a lane named in `after` or a target's `lanes` must be declared, for one) and names each problem with its fix.",
    naming,
  });
});
