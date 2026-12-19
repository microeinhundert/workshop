import { Array, Option, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { childNodes, type VisitorKeys } from './child-nodes.ts';
import { importedName } from './module-imports.ts';
import { ancestorsBelowProgram } from './node-ancestors.ts';
import { containsNode, isNodeOfType, isRuntimeFunction } from './node-types.ts';
import { staticKeyName, staticString } from './static-name.ts';

/**
 * The packages whose `Plugin` type is Vite's.
 */
const VITE_PACKAGES: readonly string[] = ['vite', 'vite-plus'];

/**
 * The name of Vite's plugin type.
 */
const PLUGIN_TYPE = 'Plugin';

/**
 * The name of a plugin's name property.
 */
const NAME_PROPERTY = 'name';

/**
 * What a module tells about Vite's plugins: the local names it gives Vite's plugin type and the visitor keys to walk
 * its nodes by.
 */
interface PluginScope {
  readonly typeNames: readonly string[];
  readonly visitorKeys: VisitorKeys;
}

/**
 * A plugin's name as a plugin object gives it, with the node that holds it.
 */
interface PluginName {
  readonly name: string;
  readonly node: ESTree.Node;
}

/**
 * A top-level variable of a module that holds a Vite plugin factory: its name and identifier, whether the module
 * exports it, and the names of the plugins it builds as objects of its own.
 */
export interface PluginFactory {
  readonly id: ESTree.Node;
  readonly isExported: boolean;
  readonly name: string;
  readonly pluginNames: readonly PluginName[];
}

/**
 * A top-level variable: its declarator and whether the module exports it.
 */
interface TopLevelVariable {
  readonly declarator: ESTree.VariableDeclarator;
  readonly isExported: boolean;
}

/**
 * The local names an import gives Vite's `Plugin` type.
 */
const pluginTypeNames = (statement: ESTree.Node): readonly string[] => {
  if (statement.type !== 'ImportDeclaration' || !Array.contains(VITE_PACKAGES, statement.source.value)) {
    return [];
  }

  return Array.flatMap(statement.specifiers, (specifier) => {
    if (specifier.type !== 'ImportSpecifier' || !Option.contains(importedName(specifier), PLUGIN_TYPE)) {
      return [];
    }

    return [specifier.local.name];
  });
};

/**
 * The declaration a top-level statement makes: an export's declaration, or the statement itself.
 */
const declarationOf = (statement: ESTree.Node): ESTree.Node | null | undefined => {
  if (statement.type !== 'ExportNamedDeclaration') {
    return statement;
  }

  return statement.declaration;
};

/**
 * The variables a top-level statement declares, exported or not.
 */
const topLevelVariables = (statement: ESTree.Node): readonly TopLevelVariable[] => {
  const declaration = declarationOf(statement);

  if (Predicate.isNullish(declaration) || declaration.type !== 'VariableDeclaration') {
    return [];
  }

  return Array.map(declaration.declarations, (declarator) => {
    return {
      declarator,
      isExported: statement.type === 'ExportNamedDeclaration',
    };
  });
};

/**
 * Every node below a node, the node itself first.
 */
const descendants = (node: ESTree.Node, visitorKeys: VisitorKeys): readonly ESTree.Node[] => {
  return [
    node,
    ...Array.flatMap(childNodes(node, visitorKeys), (child) => {
      return descendants(child, visitorKeys);
    }),
  ];
};

/**
 * Whether a node is a reference to Vite's plugin type.
 */
const isPluginTypeReference = (scope: PluginScope, node: ESTree.Node): boolean => {
  if (node.type !== 'TSTypeReference' || node.typeName.type !== 'Identifier') {
    return false;
  }

  return Array.contains(scope.typeNames, node.typeName.name);
};

/**
 * Whether a type annotation names Vite's plugin type anywhere (`Plugin`, `readonly Plugin[]`, `Effect<Plugin>`).
 */
const namesPluginType = (scope: PluginScope, annotation: ESTree.Node): boolean => {
  return Array.some(descendants(annotation, scope.visitorKeys), (node) => {
    return isPluginTypeReference(scope, node);
  });
};

/**
 * Whether a function declares that it returns a plugin, plugins or an effect of them.
 */
const returnsPlugin = (scope: PluginScope, node: ESTree.Node): boolean => {
  if (!isRuntimeFunction(node) || Predicate.isNullish(node.returnType)) {
    return false;
  }

  return namesPluginType(scope, node.returnType);
};

/**
 * The function a variable is initialized with: a function, or the function a call wraps (`Effect.fn(function* …)`).
 */
const factoryFunction = (init: ESTree.Node | null): Option.Option<ESTree.Node> => {
  if (Predicate.isNull(init) || isRuntimeFunction(init)) {
    return Option.fromNullishOr(init);
  }

  if (init.type !== 'CallExpression') {
    return Option.none();
  }

  return Array.findFirst(init.arguments, isRuntimeFunction);
};

/**
 * An expression below its `as const`.
 */
const withoutConstAssertion = (node: ESTree.Node): ESTree.Node => {
  if (node.type !== 'TSAsExpression') {
    return node;
  }

  return node.expression;
};

/**
 * The object a `satisfies Plugin` checks, below an `as const`.
 */
const checkedPlugin = (scope: PluginScope, node: ESTree.Node): Option.Option<ESTree.ObjectExpression> => {
  if (node.type !== 'TSSatisfiesExpression' || !namesPluginType(scope, node.typeAnnotation)) {
    return Option.none();
  }

  return Option.liftPredicate(withoutConstAssertion(node.expression), isNodeOfType('ObjectExpression'));
};

/**
 * Whether a `return` belongs to a function itself, not to a function nested in it (a hook of the plugin).
 */
const isOwnReturn = (owner: ESTree.Node, statement: ESTree.Node): boolean => {
  return containsNode(Array.findFirst(ancestorsBelowProgram(statement), isRuntimeFunction), owner);
};

/**
 * The object a function's own `return` gives, if it gives one.
 */
const ownReturnedObject = (owner: ESTree.Node, node: ESTree.Node): Option.Option<ESTree.ObjectExpression> => {
  if (node.type !== 'ReturnStatement' || node.argument?.type !== 'ObjectExpression') {
    return Option.none();
  }

  return Option.liftPredicate(node.argument, () => {
    return isOwnReturn(owner, node);
  });
};

/**
 * The plugin objects a function builds: the objects it returns as the plugin it declares, and those checked with
 * `satisfies Plugin`.
 */
const builtPlugins = (scope: PluginScope, owner: ESTree.Node): readonly ESTree.ObjectExpression[] => {
  const isDeclared = returnsPlugin(scope, owner);

  return Array.flatMap(descendants(owner, scope.visitorKeys), (node) => {
    const returned = isDeclared ? ownReturnedObject(owner, node) : Option.none();

    return Option.toArray(
      Option.orElse(returned, () => {
        return checkedPlugin(scope, node);
      }),
    );
  });
};

/**
 * The `name` a plugin object gives as a string.
 */
const pluginNameOf = (plugin: ESTree.ObjectExpression): Option.Option<PluginName> => {
  return Array.findFirst(plugin.properties, (property) => {
    if (property.type !== 'Property' || !Option.contains(staticKeyName(property), NAME_PROPERTY)) {
      return Option.none();
    }

    return Option.map(staticString(property.value), (name) => {
      return {
        name,
        node: property.value,
      };
    });
  });
};

/**
 * The plugin factory a top-level variable holds: a function that declares a plugin as its result or builds one.
 */
const factoryOf = (scope: PluginScope, { declarator, isExported }: TopLevelVariable): Option.Option<PluginFactory> => {
  const { id } = declarator;

  if (id.type !== 'Identifier') {
    return Option.none();
  }

  return Option.flatMap(factoryFunction(declarator.init), (node) => {
    const plugins = builtPlugins(scope, node);

    if (!returnsPlugin(scope, node) && !Array.isReadonlyArrayNonEmpty(plugins)) {
      return Option.none();
    }

    return Option.some({
      id,
      isExported,
      name: id.name,
      pluginNames: Array.flatMap(plugins, (plugin) => {
        return Option.toArray(pluginNameOf(plugin));
      }),
    });
  });
};

/**
 * The Vite plugin factories a module declares at its top level, exported or not; none when it does not import Vite's
 * `Plugin` type.
 */
export const pluginFactories = (program: ESTree.Program, visitorKeys: VisitorKeys): readonly PluginFactory[] => {
  const scope: PluginScope = {
    typeNames: Array.flatMap(program.body, pluginTypeNames),
    visitorKeys,
  };

  if (!Array.isReadonlyArrayNonEmpty(scope.typeNames)) {
    return [];
  }

  const variables: readonly TopLevelVariable[] = Array.flatMap(program.body, topLevelVariables);

  return Array.flatMap(variables, (variable) => {
    return Option.toArray(factoryOf(scope, variable));
  });
};
