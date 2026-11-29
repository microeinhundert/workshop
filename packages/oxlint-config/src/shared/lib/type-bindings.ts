import { Array, Function, HashSet, Match, Number, Option, Predicate, Record } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { childNodes, type VisitorKeys } from './child-nodes.ts';

/**
 * A declaration that binds a name in the type namespace, with the alias it introduces when it is a type alias.
 */
interface TypeBinding {
  readonly alias: Option.Option<ESTree.TSTypeAliasDeclaration>;
  readonly name: string;
  readonly scope: ESTree.Node;
}

/**
 * Type bindings of a program, grouped by the name they bind.
 */
export type TypeBindingsByName = {
  readonly [Key in string]: readonly TypeBinding[];
};

/**
 * Node types that open a lexical scope for type declarations.
 */
const TYPE_SCOPE_TYPES = HashSet.make('BlockStatement', 'Program', 'StaticBlock', 'SwitchStatement', 'TSModuleBlock');

/**
 * Nearest ancestor of a declaration that opens a type scope, starting at `ancestor`; the declaration itself when none does.
 */
const enclosingTypeScope = (ancestor: ESTree.Node | null, declaration: ESTree.Node): ESTree.Node => {
  if (Predicate.isNull(ancestor)) {
    return declaration;
  }

  if (HashSet.has(TYPE_SCOPE_TYPES, ancestor.type)) {
    return ancestor;
  }

  return enclosingTypeScope(ancestor.parent, declaration);
};

/**
 * Name a declaration binds in the type namespace: aliases, interfaces, enums, named classes and imports.
 */
const declaredTypeName = (node: ESTree.Node): Option.Option<string> => {
  return Match.value(node).pipe(
    Match.discriminator('type')('TSTypeAliasDeclaration', (alias) => {
      return Option.some(alias.id.name);
    }),
    Match.discriminator('type')('ImportDefaultSpecifier', 'ImportNamespaceSpecifier', 'ImportSpecifier', (specifier) => {
      return Option.some(specifier.local.name);
    }),
    Match.discriminator('type')('ClassDeclaration', 'ClassExpression', 'TSEnumDeclaration', 'TSInterfaceDeclaration', (declaration) => {
      return Option.map(Option.fromNullishOr(declaration.id), (id) => {
        return id.name;
      });
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Type alias a node is, when it is one.
 */
const declaredAlias = (node: ESTree.Node): Option.Option<ESTree.TSTypeAliasDeclaration> => {
  return Match.value(node).pipe(
    Match.discriminator('type')('TSTypeAliasDeclaration', (alias) => {
      return Option.some(alias);
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Type binding a node declares, scoped to its enclosing block.
 */
const declaredTypeBinding = (node: ESTree.Node): Option.Option<TypeBinding> => {
  return Option.map(declaredTypeName(node), (name) => {
    return {
      alias: declaredAlias(node),
      name,
      scope: enclosingTypeScope(node.parent, node),
    };
  });
};

/**
 * Type bindings declared by a node and its descendants, in source order.
 */
const typeBindingsWithin = (node: ESTree.Node, visitorKeys: VisitorKeys): readonly TypeBinding[] => {
  const descendantBindings = Array.flatMap(childNodes(node, visitorKeys), (child) => {
    return typeBindingsWithin(child, visitorKeys);
  });

  return Array.appendAll(Option.toArray(declaredTypeBinding(node)), descendantBindings);
};

/**
 * Every type binding of a program, grouped by name.
 */
export const collectTypeBindings = (program: ESTree.Program, visitorKeys: VisitorKeys): TypeBindingsByName => {
  return Array.groupBy(typeBindingsWithin(program, visitorKeys), (binding) => {
    return binding.name;
  });
};

/**
 * Number of parent steps from a node up to a scope, or none when the scope does not enclose the node.
 */
const scopeDistance = (scope: ESTree.Node, node: ESTree.Node | null): Option.Option<number> => {
  if (Predicate.isNull(node)) {
    return Option.none();
  }

  if (node === scope) {
    return Option.some(0);
  }

  return Option.map(scopeDistance(scope, node.parent), (distance) => {
    return distance + 1;
  });
};

/**
 * Bindings of a name whose scope encloses a use most closely; several when the innermost scope declares it more than once.
 */
export const nearestTypeBindings = (bindingsByName: TypeBindingsByName, name: string, use: ESTree.Node): readonly TypeBinding[] => {
  const candidates = Option.getOrElse(Record.get(bindingsByName, name), Function.constant([]));

  const enclosing = Array.flatMap(candidates, (binding) => {
    return Option.toArray(
      Option.map(scopeDistance(binding.scope, use), (distance) => {
        return {
          binding,
          distance,
        };
      }),
    );
  });

  const nearestDistance = Array.reduce(enclosing, Infinity, (nearest, { distance }) => {
    return Number.min(nearest, distance);
  });

  const nearest = Array.filter(enclosing, ({ distance }) => {
    return distance === nearestDistance;
  });

  return Array.map(nearest, ({ binding }) => {
    return binding;
  });
};
