import { Array, Function, Match, Option, pipe, String } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { componentDefinitions, declarators } from './effect-ui-components.ts';
import { isIdentifierNamed } from './identifier-named.ts';
import type { FunctionLike } from './local-definitions.ts';
import { isNodeOfType, isRuntimeFunction } from './node-types.ts';
import { resolveVariable } from './scope.ts';
import { staticKeyName, staticString } from './static-name.ts';
import { unwrapTypedExpression } from './typed-wrappers.ts';
import { constInitializer } from './variable-bindings.ts';
import { CAPITAL_CASE, isViewFunction, takesBuildersFirst } from './view-functions.ts';

/**
 * Where a module sits: the name of its file without the extension and the name of the directory that holds it.
 */
export interface ModulePlace {
  readonly directory: string;
  readonly stem: string;
}

/**
 * A component a module defines at its top level: the identifier it is bound to.
 */
export type ComponentBinding = ESTree.BindingIdentifier;

/**
 * The name an `Html.component` definition gives itself, and the node that gives it: the value of its `name` property.
 */
export interface ComponentName {
  readonly node: ESTree.Node;
  readonly value: string;
}

/**
 * The extension of a TypeScript module.
 */
const TYPESCRIPT_EXTENSION = /\.ts$/u;

/**
 * The segments of a file's path, with either separator.
 */
const pathSegments = (filename: string): readonly string[] => {
  return pipe(filename, String.replaceAll('\\', '/'), String.split('/'));
};

/**
 * The file name and the directory of a module, from its path.
 */
export const modulePlace = (filename: string): ModulePlace => {
  const segments = pathSegments(filename);
  const file = pipe(Array.last(segments), Option.getOrElse(Function.constant('')));
  const directory = pipe(Array.get(segments, segments.length - 2), Option.getOrElse(Function.constant('')));

  return {
    directory,
    stem: pipe(file, String.replace(TYPESCRIPT_EXTENSION, '')),
  };
};

/**
 * The directories a module's path passes through, outermost first.
 */
export const moduleDirectories = (filename: string): readonly string[] => {
  return Array.dropRight(pathSegments(filename), 1);
};

/**
 * A kebab-case name in PascalCase: `GroupPageContent` of `group-page-content`.
 */
export const pascalCase = (name: string): string => {
  return pipe(name, String.split('-'), Array.map(String.capitalize), Array.join(''));
};

/**
 * Whether a module is a part of the component its directory names: `group-page-content.ts` in `group-page/`.
 */
export const isPartOfDirectory = (place: ModulePlace): boolean => {
  return pipe(place.stem, String.startsWith(`${place.directory}-`));
};

/**
 * The object an argument passes, looked through parentheses and the TypeScript wrappers: `{ … } as Definition`.
 */
const definitionArgument = (argument: ESTree.Argument): Option.Option<ESTree.ObjectExpression> => {
  return Match.value(argument).pipe(
    Match.withReturnType<Option.Option<ESTree.ObjectExpression>>(),
    Match.discriminator('type')('SpreadElement', () => {
      return Option.none();
    }),
    Match.orElse((expression) => {
      return Option.liftPredicate(unwrapTypedExpression(expression), isNodeOfType('ObjectExpression'));
    }),
  );
};

/**
 * The definition object an `Html.component(…)` chain starts from, looked through the TypeScript wrappers.
 */
const definitionObject = (expression: ESTree.Node): Option.Option<ESTree.ObjectExpression> => {
  return Match.value(expression).pipe(
    Match.when(
      {
        type: 'CallExpression',
      },
      (call) => {
        if (call.callee.type === 'MemberExpression' && isIdentifierNamed(call.callee.property, 'component')) {
          return Option.flatMap(Array.head(call.arguments), definitionArgument);
        }

        return definitionObject(call.callee);
      },
    ),
    Match.when(
      {
        type: 'MemberExpression',
      },
      (member) => {
        return definitionObject(member.object);
      },
    ),
    Match.orElse(Option.none<ESTree.ObjectExpression>),
  );
};

/**
 * The text an expression spells, looked through the TypeScript wrappers: a string, or a `const` bound to one
 * (`const NAME = 'GroupPage'`).
 */
const resolvedString = (sourceCode: SourceCode, expression: ESTree.Expression): Option.Option<string> => {
  return Match.value(unwrapTypedExpression(expression)).pipe(
    Match.withReturnType<Option.Option<string>>(),
    Match.discriminator('type')('Identifier', (identifier) => {
      return pipe(resolveVariable(sourceCode, identifier), Option.flatMap(constInitializer), Option.map(unwrapTypedExpression), Option.flatMap(staticString));
    }),
    Match.orElse(staticString),
  );
};

/**
 * The name a definition object gives as its `name`, written as a string or a `const` bound to one.
 */
const definitionName = (sourceCode: SourceCode, definition: ESTree.ObjectExpression): Option.Option<ComponentName> => {
  return Array.findFirst(definition.properties, (property) => {
    if (property.type !== 'Property' || !Option.contains(staticKeyName(property), 'name')) {
      return Option.none();
    }

    return Option.map(resolvedString(sourceCode, property.value), (value) => {
      return {
        node: property.value,
        value,
      };
    });
  });
};

/**
 * The name an `Html.component(…)` chain gives as its `name`, when it gives one it spells statically.
 */
export const componentName = (sourceCode: SourceCode, expression: ESTree.Node): Option.Option<ComponentName> => {
  return Option.flatMap(definitionObject(expression), (definition) => {
    return definitionName(sourceCode, definition);
  });
};

/**
 * The function a declarator binds, when it binds one.
 */
const boundFunction = (declarator: ESTree.VariableDeclarator): Option.Option<FunctionLike> => {
  return Option.filter(Option.fromNullishOr(declarator.init), (value): value is FunctionLike => {
    return isRuntimeFunction(value);
  });
};

/**
 * The identifier a declarator binds, when it binds a plain name.
 */
const boundIdentifier = (declarator: ESTree.VariableDeclarator): Option.Option<ComponentBinding> => {
  return Option.liftPredicate(declarator.id, (id): id is ComponentBinding => {
    return id.type === 'Identifier';
  });
};

/**
 * Whether a function is named in CapitalCase and takes the builders `h` first.
 */
const isCapitalBuilder = (name: string, fn: FunctionLike): boolean => {
  return CAPITAL_CASE.test(name) && takesBuildersFirst(fn);
};

/**
 * Whether a function named as given draws a view: it returns one from every `return`, or it takes the builders `h`
 * first and is named in CapitalCase, as a view function is when it returns a view through a helper (`Match`, a part).
 */
const isComponentFunction = (name: string, fn: FunctionLike): boolean => {
  return isViewFunction(fn) || isCapitalBuilder(name, fn);
};

/**
 * A view function a module defines, at its top level or inside another function: the identifier it is bound to and
 * the function.
 */
export interface ViewFunction {
  readonly binding: ComponentBinding;
  readonly fn: FunctionLike;
}

/**
 * Which top-level functions a collection keeps, by the name they are bound to and the function.
 */
type FunctionFilter = (name: string, fn: FunctionLike) => boolean;

/**
 * The top-level function a declarator binds, when it binds one the filter keeps.
 */
const boundViewFunction = (declarator: ESTree.VariableDeclarator, keeps: FunctionFilter): Option.Option<ViewFunction> => {
  return Option.flatMap(boundIdentifier(declarator), (binding) => {
    return pipe(
      boundFunction(declarator),
      Option.filter((fn) => {
        return keeps(binding.name, fn);
      }),
      Option.map((fn) => {
        return {
          binding,
          fn,
        };
      }),
    );
  });
};

/**
 * The function a function declaration declares, when the filter keeps it.
 */
const functionViewFunction = (declaration: ESTree.Function, keeps: FunctionFilter): readonly ViewFunction[] => {
  return pipe(
    Option.fromNullishOr(declaration.id),
    Option.filter((id) => {
      return keeps(id.name, declaration);
    }),
    Option.map((binding) => {
      return {
        binding,
        fn: declaration,
      };
    }),
    Option.toArray,
  );
};

/**
 * The function a function declaration is, when the filter keeps it.
 */
const declaredViewFunction = (statement: ESTree.Node, keeps: FunctionFilter): readonly ViewFunction[] => {
  return Match.value(statement).pipe(
    Match.when(
      {
        type: 'ExportNamedDeclaration',
      },
      (exported) => {
        return pipe(
          Option.fromNullishOr(exported.declaration),
          Option.toArray,
          Array.flatMap((declaration) => {
            return declaredViewFunction(declaration, keeps);
          }),
        );
      },
    ),
    Match.when(
      {
        type: 'FunctionDeclaration',
      },
      (declaration) => {
        return functionViewFunction(declaration, keeps);
      },
    ),
    Match.orElse(Function.constant([])),
  );
};

/**
 * The functions a module defines at its top level that the filter keeps, exported or not, in source order.
 */
const topLevelFunctions = (program: ESTree.Program, keeps: FunctionFilter): readonly ViewFunction[] => {
  return Array.flatMap(program.body, (statement) => {
    return [
      ...declaredViewFunction(statement, keeps),
      ...Array.flatMap(declarators(statement), (declarator) => {
        return Option.toArray(boundViewFunction(declarator, keeps));
      }),
    ];
  });
};

/**
 * The view functions a module defines at its top level, exported or not, in source order.
 */
export const viewFunctions = (program: ESTree.Program): readonly ViewFunction[] => {
  return topLevelFunctions(program, isComponentFunction);
};

/**
 * Whether a function takes the builders `h` first.
 */
const takesBuilders: FunctionFilter = (_name, fn) => {
  return takesBuildersFirst(fn);
};

/**
 * The function a declarator binds, at any depth, when it takes the builders `h` first, whatever it returns: a view
 * function or a helper that builds a list of children, a function or anything else from `h`.
 */
export const boundBuilderFunction = (declarator: ESTree.VariableDeclarator): Option.Option<ViewFunction> => {
  return boundViewFunction(declarator, takesBuilders);
};

/**
 * The function a function declaration declares, at any depth, when it takes the builders `h` first.
 */
export const declaredBuilderFunction = (declaration: ESTree.Function): Option.Option<ViewFunction> => {
  return Array.head(functionViewFunction(declaration, takesBuilders));
};

/**
 * The identifiers of the view functions a module defines at its top level, in source order.
 */
const viewFunctionBindings = (program: ESTree.Program): readonly ComponentBinding[] => {
  return Array.map(viewFunctions(program), (view) => {
    return view.binding;
  });
};

/**
 * The components a module defines at its top level: its `Html.component(…)` bindings and its view functions.
 */
export const componentBindings = (sourceCode: SourceCode): readonly ComponentBinding[] => {
  return [
    ...Array.flatMap(componentDefinitions(sourceCode), (declarator) => {
      return Option.toArray(boundIdentifier(declarator));
    }),
    ...viewFunctionBindings(sourceCode.ast),
  ];
};
