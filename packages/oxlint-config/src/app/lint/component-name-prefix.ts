import { Array, Function, Option, pipe, Predicate, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { componentBindings, componentName } from '../../shared/lib/effect-ui/component-bindings.ts';
import { componentConstructions } from '../../shared/lib/effect-ui/component-constructions.ts';
import { isPartOfDirectory, modulePlace, pascalCase } from '../../shared/lib/module-place.ts';

/**
 * A capital letter, which starts the word after a component's head: `Card` in `ViewerStageCard`.
 */
const WORD_START = /^[A-Z]/u;

/**
 * Whether a name is the head.
 */
const isHead = (head: string): Predicate.Predicate<string> => {
  return (name) => {
    return name === head;
  };
};

/**
 * Whether a name starts with the head and goes on with a new word.
 */
const startsNewWord = (head: string): Predicate.Predicate<string> => {
  return pipe(
    String.startsWith(head),
    Predicate.and((name) => {
      return WORD_START.test(pipe(name, String.slice(head.length)));
    }),
  );
};

/**
 * Whether a component's name is the head or starts with it and goes on with a new word.
 */
const startsWithHead = (name: string, head: string): boolean => {
  return pipe(isHead(head), Predicate.or(startsNewWord(head)))(name);
};

/**
 * The heads a module's components may start with: the module's name in PascalCase and, for a part of a component, the
 * name of its directory.
 */
const moduleHeads = (filename: string): readonly [string, ...string[]] => {
  const place = modulePlace(filename);
  const head = pascalCase(place.stem);

  if (!isPartOfDirectory(place)) {
    return [head];
  }

  return [head, pascalCase(place.directory)];
};

/**
 * Reports a component whose name starts with none of the module's heads.
 */
const checkBinding = (context: Context, heads: readonly [string, ...string[]], binding: ESTree.BindingIdentifier) => {
  if (
    Array.some(heads, (candidate) => {
      return startsWithHead(binding.name, candidate);
    })
  ) {
    return;
  }

  context.report({
    data: {
      head: Array.headNonEmpty(heads),
      name: binding.name,
    },
    messageId: 'foreignPrefix',
    node: binding,
  });
};

/**
 * Reports a component definition whose `name` is not the module's head.
 */
const checkName = (context: Context, head: string, construction: ESTree.CallExpression) => {
  pipe(
    componentName(context.sourceCode, construction),
    Option.filter((name) => {
      return name.value !== head;
    }),
    Option.match({
      onNone: Function.constVoid,
      onSome: (name) => {
        context.report({
          data: {
            head,
            name: name.value,
          },
          messageId: 'foreignName',
          node: name.node,
        });
      },
    }),
  );
};

/**
 * Requires the components a module defines to share the module's name as a prefix, so a file holds one component family
 * and its name finds them: the head is the file's name in PascalCase (`ViewerStage` of `viewer-stage.ts`), and every
 * `Html.component(…)` binding and view function at the module's top level is the head or starts with it followed by a
 * capital (`ViewerStageArrow`). A part of a component, a module named `<directory>-<part>.ts` in the component's
 * directory, may use the directory's name as its head instead. The `name` an `Html.component` gives itself is the head
 * exactly, so the component, its file and the name its history state and hydration are keyed by agree; it is read
 * through a `const` it is bound to and through a definition object wrapped in `as` or `satisfies`.
 */
export const componentNamePrefix = defineRule({
  create: (context) => {
    const heads = moduleHeads(context.filename);

    return {
      Program: () => {
        Array.forEach(componentBindings(context.sourceCode), (binding) => {
          checkBinding(context, heads, binding);
        });
        Array.forEach(componentConstructions(context.sourceCode), (construction) => {
          checkName(context, Array.headNonEmpty(heads), construction);
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require the components of a module to share its name as their prefix.',
    },
    messages: {
      foreignName: 'This component is named `{{name}}` in a module whose name gives `{{head}}`. Name it `{{head}}`, or move it to a module named for it.',
      foreignPrefix:
        "`{{name}}` does not start with `{{head}}`, the name of its module. Rename it `{{head}}…`, or move it to a module named for it. A wrapper of a kit component whose name would clash with the kit's own keeps the module's head and adds a word for its role (`SelectControl` of `select.ts` wrapping the kit's `Select`, `ButtonLink`).",
    },
    type: 'suggestion',
  },
});
