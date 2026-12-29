import { Array, Function, Option, pipe, Predicate, String } from 'effect';
import type { ESTree, Fix, Fixer, SourceCode, Variable } from 'vite-plus/lint/plugins';

import { declarationPaths } from '../module-imports.ts';
import { bindingNamedAt } from '../scope.ts';
import { effectSpecifier } from './effect-reexports.ts';

/**
 * A module of `effect` as a fix may write it where a node is: the local name to write, and the fixes that add the
 * import the name needs, none where the module already imports it.
 */
interface EffectModuleImport {
  readonly imports: (fixer: Fixer) => readonly Fix[];
  readonly name: string;
}

/**
 * Whether a binding is a value import: an import binding that no `type`
 * modifier, on the declaration or on its specifier, makes a type.
 */
const isValueImport = ({ defs }: Variable): boolean => {
  return Array.some(defs, (definition) => {
    if (definition.type !== 'ImportBinding') {
      return false;
    }

    return !Predicate.hasProperty(definition.node, 'importKind') || definition.node.importKind !== 'type';
  });
};

/**
 * Whether a statement is an import declaration, of values or of types.
 */
const isImportDeclaration = (statement: ESTree.Node): statement is ESTree.ImportDeclaration => {
  return statement.type === 'ImportDeclaration';
};

/**
 * Whether an import declaration imports values, not only types (`import type { … }`).
 */
const isValueDeclaration = (statement: ESTree.Node): statement is ESTree.ImportDeclaration => {
  return isImportDeclaration(statement) && statement.importKind !== 'type';
};

/**
 * The local name under which a module imports a module of `effect` as a value (`Boolean`, `Function`), checked to
 * resolve to that import where the node is; none for a module imported as a type only, shadowed there or not imported.
 */
export const effectModuleName = (sourceCode: SourceCode, node: ESTree.Node, module: string): Option.Option<string> => {
  return pipe(
    sourceCode.ast.body,
    Array.filter(isValueDeclaration),
    Array.flatMap((statement) => {
      return Array.filter(declarationPaths(statement, 'effect'), ([, path]) => {
        return Predicate.isTupleOf(path, 1) && path[0] === module;
      });
    }),
    Array.findFirst(([local]) => {
      return Option.liftPredicate(local, () => {
        return Option.exists(bindingNamedAt(sourceCode, node, local), isValueImport);
      });
    }),
  );
};

/**
 * Whether no binding of a name reaches a node: no import, declaration or
 * parameter of it, a global of the platform such as `Function` aside.
 */
const isNameFree = (sourceCode: SourceCode, node: ESTree.Node, name: string): boolean => {
  return !Option.exists(bindingNamedAt(sourceCode, node, name), ({ defs }) => {
    return Array.isReadonlyArrayNonEmpty(defs);
  });
};

/**
 * The named imports of a value import of `effect` itself (or of a kit's re-export of it, `effectSpecifier`), the first
 * such declaration of the module; none for a module that has none.
 */
const effectNamedImports = (sourceCode: SourceCode): Option.Option<readonly ESTree.ImportSpecifier[]> => {
  return Array.findFirst(Array.filter(sourceCode.ast.body, isValueDeclaration), (declaration) => {
    const named = Array.filter(declaration.specifiers, (specifier): specifier is ESTree.ImportSpecifier => {
      return specifier.type === 'ImportSpecifier';
    });

    return Option.liftPredicate(named, () => {
      return effectSpecifier(declaration.source.value) === 'effect' && Array.isReadonlyArrayNonEmpty(named);
    });
  });
};

/**
 * The fix that adds a module to the named imports of `effect`, in the place the
 * sorted list gives it (the order of `perfectionist/sort-named-imports`, which
 * ignores case): before the first name that sorts after it, or after the last.
 */
const addToNamedImports = (fixer: Fixer, specifiers: readonly ESTree.ImportSpecifier[], module: string): Option.Option<Fix> => {
  const key = String.toLowerCase(module);

  const following = Array.findFirst(specifiers, (specifier) => {
    return String.toLowerCase(specifier.local.name) > key;
  });

  if (Option.isSome(following)) {
    return Option.some(fixer.insertTextBefore(following.value, `${module}, `));
  }

  return Option.map(Array.last(specifiers), (last) => {
    return fixer.insertTextAfter(last, `, ${module}`);
  });
};

/**
 * The fix that adds a declaration importing the module from `effect`: after
 * the last import, or at the top of the module, below a hashbang line.
 */
const addImportDeclaration = (fixer: Fixer, sourceCode: SourceCode, module: string): Fix => {
  const declaration = `import { ${module} } from 'effect';`;
  const lastImport = Array.findLast(sourceCode.ast.body, isImportDeclaration);

  if (Option.isSome(lastImport)) {
    return fixer.insertTextAfter(lastImport.value, `\n${declaration}`);
  }

  // The program node of a plugin carries no hashbang, so the text tells whether the first line is one.
  const hashbangEnd = pipe(Option.liftPredicate(sourceCode.text, String.startsWith('#!')), Option.flatMap(String.indexOf('\n')));

  return Option.match(hashbangEnd, {
    onNone: () => {
      return fixer.insertTextBeforeRange([0, 0], `${declaration}\n`);
    },
    onSome: (end) => {
      return fixer.insertTextAfterRange([0, end], `\n${declaration}`);
    },
  });
};

/**
 * A module of `effect` as a fix may write it where a node is: under the name the module imports it as, or under its
 * own name with the import added, to the named imports of `effect` or as a declaration of its own. None where the
 * module's own name is bound there to something else (a local `const Function`, a parameter, an import of it as a
 * type), since an import added beside it would clash or the name would not reach the import.
 */
export const effectModuleImport = (sourceCode: SourceCode, node: ESTree.Node, module: string): Option.Option<EffectModuleImport> => {
  const imported = effectModuleName(sourceCode, node, module);

  if (Option.isSome(imported)) {
    return Option.some({
      imports: Function.constant([]),
      name: imported.value,
    });
  }

  if (!isNameFree(sourceCode, node, module)) {
    return Option.none();
  }

  return Option.some({
    imports: (fixer) => {
      return Option.match(effectNamedImports(sourceCode), {
        onNone: () => {
          return [addImportDeclaration(fixer, sourceCode, module)];
        },
        onSome: (specifiers) => {
          return Option.toArray(addToNamedImports(fixer, specifiers, module));
        },
      });
    },
    name: module,
  });
};
