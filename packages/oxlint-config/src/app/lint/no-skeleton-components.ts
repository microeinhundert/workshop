import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { buildsComponent, EFFECT_UI, isComponentConstruction } from '../../shared/lib/effect-ui/component-constructions.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { packageReferences, type References } from '../../shared/lib/references.ts';
import { staticKeyName, staticString } from '../../shared/lib/static-name.ts';
import { isSyntaxWrapper, unwrapTypedExpression } from '../../shared/lib/typed-wrappers.ts';

/**
 * A name that says it is a loading stand-in: it ends in `Skeleton`, or in `SkeletonNoDeps` for a stand-in built
 * without its dependencies.
 */
const SKELETON_NAME = /Skeleton(?:NoDeps)?$/u;

/**
 * A component name a definition declares, and the literal that spells it.
 */
interface DeclaredName {
  readonly literal: ESTree.Node;
  readonly name: string;
}

/**
 * Whether a declared name says it is a loading stand-in.
 */
const isStandInName = ({ name }: DeclaredName): boolean => {
  return SKELETON_NAME.test(name);
};

/**
 * Whether a binding's initializer is something a component could be: a function, a class or a built HTML component,
 * through parentheses and TypeScript wrappers.
 */
const isComponentLike = (references: References, initializer: ESTree.Expression): boolean => {
  return Match.value(unwrapTypedExpression(initializer)).pipe(
    Match.discriminator('type')('ArrowFunctionExpression', 'FunctionExpression', 'ClassExpression', Function.constTrue),
    Match.orElse((other) => {
      return buildsComponent(references, other);
    }),
  );
};

/**
 * The `name` an HTML component declares in its definition (`Html.component({ name: 'Card' })`), with the literal that
 * spells it.
 */
const declaredComponentName = (call: ESTree.CallExpression): Option.Option<DeclaredName> => {
  return pipe(
    Array.head(call.arguments),
    Option.filter(isNodeOfType('ObjectExpression')),
    Option.flatMap((definition) => {
      return Array.findFirst(definition.properties, (property) => {
        if (property.type !== 'Property' || !Option.contains(staticKeyName(property), 'name')) {
          return Option.none();
        }

        return Option.map(staticString(property.value), (name) => {
          return {
            literal: property.value,
            name,
          };
        });
      });
    }),
  );
};

/**
 * The name a function or class declaration or expression is given.
 */
const declaredId = (id: ESTree.BindingIdentifier | null): Option.Option<DeclaredName> => {
  return Option.map(Option.fromNullishOr(id), (named) => {
    return {
      literal: named,
      name: named.name,
    };
  });
};

/**
 * The name a node gives something that could be a component: a component's declared `name`, a function or class
 * declaration's or expression's name, or the name of a binding initialized with a function, class or component.
 */
const namedCandidate = (references: References, node: ESTree.Node): Option.Option<DeclaredName> => {
  return Match.value(node).pipe(
    Match.withReturnType<Option.Option<DeclaredName>>(),
    Match.discriminator('type')('CallExpression', (call) => {
      if (!isComponentConstruction(references, call)) {
        return Option.none();
      }

      return declaredComponentName(call);
    }),
    Match.discriminator('type')('ClassDeclaration', 'ClassExpression', 'FunctionDeclaration', (declaration) => {
      return declaredId(declaration.id);
    }),
    Match.discriminator('type')('VariableDeclarator', (declarator) => {
      if (declarator.id.type !== 'Identifier' || Predicate.isNull(declarator.init) || !isComponentLike(references, declarator.init)) {
        return Option.none();
      }

      return declaredId(declarator.id);
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Whether a parent builds on its child without changing what it is: a call of it, a member read from it, or a wrapper
 * around it.
 */
const isChainLink = (parent: ESTree.Node, child: ESTree.Node): boolean => {
  return Match.value(parent).pipe(
    Match.discriminator('type')('CallExpression', ({ callee }) => {
      return callee === child;
    }),
    Match.discriminator('type')('MemberExpression', ({ object }) => {
      return object === child;
    }),
    Match.orElse(isSyntaxWrapper),
  );
};

/**
 * The declarator a component is bound by: the one whose initializer is the node, or a chain built on it through
 * parentheses, TypeScript wrappers, members and calls (`const Card = Html.component(definition).make(behaviour)`).
 */
const bindingDeclarator = (node: ESTree.Node): Option.Option<ESTree.VariableDeclarator> => {
  return Option.flatMap(Option.fromNullishOr(node.parent), (parent) => {
    return Match.value(parent).pipe(
      Match.withReturnType<Option.Option<ESTree.VariableDeclarator>>(),
      Match.discriminator('type')('VariableDeclarator', (declarator) => {
        return Option.liftPredicate(declarator, ({ init }) => {
          return init === node;
        });
      }),
      Match.orElse((link) => {
        return pipe(
          Option.liftPredicate(link, (candidate) => {
            return isChainLink(candidate, node);
          }),
          Option.flatMap(bindingDeclarator),
        );
      }),
    );
  });
};

/**
 * Whether a component construction is bound by a binding that is itself reported, which names the stand-in once.
 */
const isReportedThroughBinding = (references: References, call: ESTree.CallExpression): boolean => {
  return Option.exists(bindingDeclarator(call), (declarator) => {
    return Option.exists(namedCandidate(references, declarator), isStandInName);
  });
};

/**
 * Bans a loading stand-in written as a component of its own: a function, class or component bound to a name ending in
 * `Skeleton` (or `SkeletonNoDeps`), or a component whose declared `name` does. A component shows its own markup while
 * it loads, with stand-in values built by `Placeholder.make` from its schema inside a loading region, so the stand-in
 * cannot drift from the view it stands in for. A binding of any other value (`htmlSkeleton = '<div>'`) is left alone.
 */
export const noSkeletonComponents = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, EFFECT_UI);

    /**
     * Reports a node whose name says it is a skeleton.
     */
    const check = (node: ESTree.Node) => {
      Option.match(Option.filter(namedCandidate(references, node), isStandInName), {
        onNone: Function.constVoid,
        onSome: ({ literal, name }) => {
          context.report({
            data: {
              name,
            },
            messageId: 'skeletonComponent',
            node: literal,
          });
        },
      });
    };

    return {
      CallExpression: (node) => {
        if (!isReportedThroughBinding(references, node)) {
          check(node);
        }
      },
      ClassDeclaration: check,
      ClassExpression: check,
      FunctionDeclaration: check,
      VariableDeclarator: check,
    };
  },
  meta: {
    docs: {
      description: 'Disallow loading stand-ins written as *Skeleton components.',
    },
    messages: {
      skeletonComponent: 'Drop `{{name}}`: render the component itself while it loads, with stand-in values built by `Placeholder.make` from its schema in a loading region.',
    },
    type: 'suggestion',
  },
});
