import { Array, HashSet, Match, Option, pipe, Predicate, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { bindingNamedAt } from '../../shared/lib/scope.ts';

/**
 * The name of a props or options interface: the component it serves, then `Props` or `Options`.
 */
const INTERFACE_NAME = /^(?<component>[A-Z]\w*?)(?<kind>Props|Options)$/u;

/**
 * Definitions that declare a value of the module: a constant, a function or a class.
 */
const VALUE_DEFINITIONS = HashSet.make('ClassName', 'FunctionName', 'Variable');

/**
 * The leading stars and whitespace of a JSDoc comment's text.
 */
const JSDOC_LEAD = /^[\s*]*/u;

/**
 * The component an interface serves and how it serves it, read from its name.
 */
interface ServedComponent {
  readonly component: string;
  readonly kind: string;
}

/**
 * The component a props or options interface is named for, or none for any other interface.
 */
const servedComponent = (name: string): Option.Option<ServedComponent> => {
  return pipe(
    name,
    String.match(INTERFACE_NAME),
    Option.flatMapNullishOr((match) => {
      return match.groups;
    }),
    Option.flatMap(({ component, kind }) => {
      if (Predicate.isUndefined(component) || Predicate.isUndefined(kind)) {
        return Option.none();
      }

      return Option.some({
        component,
        kind,
      });
    }),
  );
};

/**
 * The statement a module-level interface's comment precedes: its `export` wrapper or the interface itself; none for an
 * interface below the module level.
 */
const moduleStatement = (declaration: ESTree.TSInterfaceDeclaration): Option.Option<ESTree.Node> => {
  const { parent } = declaration;

  return Match.value(parent).pipe(
    Match.discriminator('type')('Program', () => {
      return Option.some<ESTree.Node>(declaration);
    }),
    Match.discriminator('type')('ExportNamedDeclaration', (exported) => {
      return Option.liftPredicate<ESTree.Node>(exported, () => {
        return exported.parent.type === 'Program';
      });
    }),
    Match.orElse(Option.none<ESTree.Node>),
  );
};

/**
 * Whether the module declares a value named `name` as a constant, function or class.
 */
const declaresValue = (context: Context, statement: ESTree.Node, name: string): boolean => {
  return Option.exists(bindingNamedAt(context.sourceCode, statement, name), (variable) => {
    return Array.some(variable.defs, (definition) => {
      return HashSet.has(VALUE_DEFINITIONS, definition.type);
    });
  });
};

/**
 * Whether the comment directly before a statement opens with `<Kind> of {@link <Component>}`.
 */
const isComponentDoc = (context: Context, statement: ESTree.Node, served: ServedComponent): boolean => {
  return Option.exists(Array.last(context.sourceCode.getCommentsBefore(statement)), (comment) => {
    return comment.type === 'Block' && pipe(comment.value, String.replace(JSDOC_LEAD, ''), String.startsWith(`${served.kind} of {@link ${served.component}}`));
  });
};

/**
 * The component a module-level props or options interface serves, when the module declares it, with the statement its
 * comment precedes.
 */
const documentedComponent = (context: Context, declaration: ESTree.TSInterfaceDeclaration) => {
  return Option.flatMap(moduleStatement(declaration), (statement) => {
    return Option.map(
      Option.filter(servedComponent(declaration.id.name), ({ component }) => {
        return declaresValue(context, statement, component);
      }),
      (served) => {
        return {
          served,
          statement,
        };
      },
    );
  });
};

/**
 * Requires the JSDoc of a component's props interface to open with `Props of {@link Component}` and of its options
 * interface with `Options of {@link Component}`, so the interface links the component it serves and every component's
 * inputs read alike. An interface counts as the component's when it is named after a constant, function or class of
 * its module (`GroupHeroProps` beside `GroupHero`).
 */
export const componentPropsDoc = defineRule({
  create: (context) => {
    return {
      TSInterfaceDeclaration: (node) => {
        const documented = documentedComponent(context, node);

        if (Option.isNone(documented) || isComponentDoc(context, documented.value.statement, documented.value.served)) {
          return;
        }

        context.report({
          data: {
            component: documented.value.served.component,
            kind: documented.value.served.kind,
          },
          messageId: 'componentDoc',
          node: node.id,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require a component props or options interface to be documented as `Props of {@link X}` or `Options of {@link X}`.',
    },
    messages: {
      componentDoc: 'Open this JSDoc with `{{kind}} of {@link {{component}}}`, so the interface links the component it serves and every component documents its inputs alike; each field is documented on the field itself (`house/member-doc-on-member`).',
    },
    type: 'suggestion',
  },
});
