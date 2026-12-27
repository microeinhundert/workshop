import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { Array, Option, pipe, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { componentConstructions, EFFECT_UI } from '../../shared/lib/effect-ui/component-constructions.ts';
import { modulePlace } from '../../shared/lib/module-place.ts';
import { isReferenceTo, packageReferences, type References } from '../../shared/lib/references.ts';

/**
 * The constructors of a Command below the package.
 */
const COMMAND_CONSTRUCTORS: readonly string[] = ['Command.Service', 'Command.make'];

/**
 * The suffix of the module that holds the Commands of the component beside it.
 */
const COMMANDS_SUFFIX = '-commands';

/**
 * The text of a file; none when it cannot be read.
 */
const readText = Option.liftThrowable((path: string) => {
  return readFileSync(path, 'utf8');
});

/**
 * Whether a module is `<c>-commands.ts` in the directory `<c>/` of a component that defines it and imports it: `<c>.ts`
 * beside it holds an `Html.component` and an import whose specifier ends in `/<c>-commands.ts` (the `#src/…` alias,
 * since relative imports are forbidden).
 */
const isCommandsOfIssuer = (filename: string): boolean => {
  const { directory, stem } = modulePlace(filename);

  if (stem !== String.concat(directory, COMMANDS_SUFFIX)) {
    return false;
  }

  return Option.exists(readText(join(dirname(filename), `${directory}.ts`)), (source) => {
    return pipe(source, String.includes('Html.component(')) && pipe(source, String.includes(`/${stem}.ts'`));
  });
};

/**
 * Reports a node that reads a Command constructor.
 */
const reportCommand = (context: Context, references: References, node: ESTree.Node): void => {
  if (!isReferenceTo(references, node, COMMAND_CONSTRUCTORS)) {
    return;
  }

  context.report({
    messageId: 'commandOutsideIssuer',
    node,
  });
};

/**
 * Keeps each Command in the module of the component that issues it: a `Command.Service` or `Command.make` in a module
 * that defines no `Html.component` is reported, whether read from the `Command` module or imported by name from
 * `@effect/ui/Command` (`import { make } from '@effect/ui/Command'`), also in a `client/` directory. What several
 * issuers share there are the pieces a Command is built from (its options, its save function), never a Command, which
 * only the issuing component's module defines. A component whose module outgrows the size limits keeps its Commands in
 * `<c>-commands.ts` of its directory `<c>/`, accepted when `<c>.ts` beside it defines the component and imports it.
 */
export const commandInIssuerFile = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, EFFECT_UI);

    if (Array.isReadonlyArrayNonEmpty(componentConstructions(context.sourceCode)) || isCommandsOfIssuer(context.filename)) {
      return {};
    }

    return {
      CallExpression: (node) => {
        if (node.callee.type === 'Identifier') {
          reportCommand(context, references, node.callee);
        }
      },
      MemberExpression: (node) => {
        reportCommand(context, references, node);
      },
    };
  },
  meta: {
    docs: {
      description: 'Require each Effect UI Command to be defined in the module of the component that issues it.',
    },
    messages: {
      commandOutsideIssuer:
        "This module defines no component. Define the Command in the module of the component that issues it (or in `<c>-commands.ts` beside a component `<c>.ts` that imports it), or share its pieces (options, a save function) from the feature's `client/` directory.",
    },
    type: 'suggestion',
  },
});
