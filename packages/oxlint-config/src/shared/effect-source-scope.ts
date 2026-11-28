import { Array, Match, Option, pipe, Predicate, Record, Tuple } from 'effect';
import { type ExportNamedDeclaration, type Function as FunctionNode, type ImportDeclaration, type ModuleExportName, parseSync, type Program, type Statement, type VariableDeclarator } from 'oxc-parser';

/**
 * A source file of Effect: where it is and what it holds.
 */
export interface ModuleFile {
  readonly path: string;
  readonly text: string;
}

/**
 * How a source file of Effect reads another one: the file a relative specifier names, from the file that imports it.
 */
export type Resolve = (specifier: string, from: string) => Option.Option<ModuleFile>;

/**
 * A declaration of a name: a function declaration (one signature of an overloaded function, or its implementation) or a
 * variable declarator.
 */
export type Definition = FunctionNode | VariableDeclarator;

/**
 * A name a module imports (or re-exports) from another: the module it names and the export it reads (`*` for a namespace).
 */
export interface ImportedName {
  readonly imported: string;
  readonly specifier: string;
}

/**
 * A parsed module with the names it declares, imports and exports.
 */
export interface Scope {
  readonly declarations: Record.ReadonlyRecord<string, readonly Statement[]>;
  readonly exports: Record.ReadonlyRecord<string, string>;
  readonly file: ModuleFile;
  readonly imports: Record.ReadonlyRecord<string, ImportedName>;
}

/**
 * Whether a node is a function declaration: the implementation of a function, or one signature of an overloaded one
 * (`TSDeclareFunction`).
 */
export const isFunctionDeclaration = (node: { readonly type: string }): node is FunctionNode => {
  return node.type === 'FunctionDeclaration' || node.type === 'TSDeclareFunction';
};

/**
 * The name of an identifier node, none for any other node.
 */
export const identifierName = (node: { readonly name?: unknown; readonly type: string }): Option.Option<string> => {
  return Option.filter(Option.liftPredicate(node.name, Predicate.isString), () => {
    return node.type === 'Identifier';
  });
};

/**
 * The name an export or import specifier gives, whether written as an identifier or as a string.
 */
const specifierName = (node: ModuleExportName): string => {
  return Match.value(node).pipe(
    Match.discriminator('type')('Literal', ({ value }) => {
      return value;
    }),
    Match.orElse(({ name }) => {
      return name;
    }),
  );
};

/**
 * The declaration a statement exports, past the `export`.
 */
const declarationOf = (statement: Statement): Statement => {
  return Match.value(statement).pipe(
    Match.withReturnType<Statement>(),
    Match.discriminator('type')('ExportNamedDeclaration', ({ declaration }) => {
      return Option.getOrElse(Option.fromNullishOr(declaration), () => {
        return statement;
      });
    }),
    Match.orElse((other) => {
      return other;
    }),
  );
};

/**
 * The local names a statement declares.
 */
const declaredNames = (statement: Statement): readonly string[] => {
  return Match.value(declarationOf(statement)).pipe(
    Match.withReturnType<readonly string[]>(),
    Match.discriminator('type')('VariableDeclaration', ({ declarations }) => {
      return Array.flatMap(declarations, ({ id }) => {
        return Option.toArray(identifierName(id));
      });
    }),
    Match.when(isFunctionDeclaration, ({ id }) => {
      return pipe(id, Option.fromNullishOr, Option.flatMap(identifierName), Option.toArray);
    }),
    Match.orElse(() => {
      return [];
    }),
  );
};

/**
 * What the specifiers of an `export { … }` declaration export, by the exported name: the local name it reads, or, for a
 * re-export (`export { x } from './Other.ts'`), its own name, which `importsOf` reads as an import.
 */
const exportedSpecifiers = (statement: ExportNamedDeclaration): readonly (readonly [string, string])[] => {
  return Array.map(statement.specifiers, (specifier) => {
    return Option.match(Option.fromNullishOr(statement.source), {
      onNone: () => {
        return Tuple.make(specifierName(specifier.exported), specifierName(specifier.local));
      },
      onSome: () => {
        return Tuple.make(specifierName(specifier.exported), specifierName(specifier.exported));
      },
    });
  });
};

/**
 * The names a program exports, by the exported name: `export const x`, `export function x` and `export { local as x }`.
 */
const exportsOf = (program: Program): Scope['exports'] => {
  return Record.fromEntries(
    Array.flatMap(program.body, (statement) => {
      return Match.value(statement).pipe(
        Match.discriminator('type')('ExportNamedDeclaration', (named) => {
          return Option.match(Option.fromNullishOr(named.declaration), {
            onNone: () => {
              return exportedSpecifiers(named);
            },
            onSome: () => {
              return Array.map(declaredNames(named), (name) => {
                return Tuple.make(name, name);
              });
            },
          });
        }),
        Match.orElse(() => {
          return [];
        }),
      );
    }),
  );
};

/**
 * The export an import specifier reads from its module: the name of a named import, `*` for a namespace or a default.
 */
const importedExport = (specifier: ImportDeclaration['specifiers'][number]): string => {
  return Match.value(specifier).pipe(
    Match.discriminator('type')('ImportSpecifier', ({ imported }) => {
      return specifierName(imported);
    }),
    Match.orElse(() => {
      return '*';
    }),
  );
};

/**
 * The names an import declaration binds, by the local name.
 */
const importEntries = ({ source, specifiers }: ImportDeclaration): readonly (readonly [string, ImportedName])[] => {
  return Array.map(specifiers, (specifier) => {
    return Tuple.make(specifier.local.name, {
      imported: importedExport(specifier),
      specifier: source.value,
    });
  });
};

/**
 * The names a re-export (`export { x } from './Other.ts'`) reads from another module, by the exported name.
 */
const reexportEntries = ({ source, specifiers }: ExportNamedDeclaration): readonly (readonly [string, ImportedName])[] => {
  return pipe(
    source,
    Option.fromNullishOr,
    Option.toArray,
    Array.flatMap(({ value }) => {
      return Array.map(specifiers, (specifier) => {
        return Tuple.make(specifierName(specifier.exported), {
          imported: specifierName(specifier.local),
          specifier: value,
        });
      });
    }),
  );
};

/**
 * The names a program imports, by the local name, and the names it re-exports from another module, by the exported name.
 */
const importsOf = (program: Program): Scope['imports'] => {
  return Record.fromEntries(
    Array.flatMap(program.body, (statement) => {
      return Match.value(statement).pipe(
        Match.withReturnType<readonly (readonly [string, ImportedName])[]>(),
        Match.discriminator('type')('ImportDeclaration', importEntries),
        Match.discriminator('type')('ExportNamedDeclaration', reexportEntries),
        Match.orElse(() => {
          return [];
        }),
      );
    }),
  );
};

/**
 * The statements of a program that declare each local name: one for a variable, several for an overloaded function.
 */
const declarationsOf = (program: Program): Scope['declarations'] => {
  return pipe(
    program.body,
    Array.flatMap((statement) => {
      return Array.map(declaredNames(statement), (name) => {
        return Tuple.make(name, declarationOf(statement));
      });
    }),
    Array.groupBy(([name]) => {
      return name;
    }),
    Record.map(
      Array.map(([, statement]) => {
        return statement;
      }),
    ),
  );
};

/**
 * The scopes parsed so far, by source file: `Effect.ts` aliases the same internal module a thousand times.
 */
const SCOPES = new WeakMap<ModuleFile, Scope>();

/**
 * The scope of a source file, parsed as TypeScript once per file object.
 */
export const scopeOf = (file: ModuleFile): Scope => {
  return Option.getOrElse(Option.fromNullishOr(SCOPES.get(file)), () => {
    const { program } = parseSync(file.path, file.text, {
      lang: 'ts',
    });

    const scope: Scope = {
      declarations: declarationsOf(program),
      exports: exportsOf(program),
      file,
      imports: importsOf(program),
    };

    SCOPES.set(file, scope);

    return scope;
  });
};

/**
 * The variable declarators and function declarations a local name stands for.
 */
export const definitionsOf = (scope: Scope, name: string): readonly Definition[] => {
  return pipe(
    Record.get(scope.declarations, name),
    Option.getOrElse((): readonly Statement[] => {
      return [];
    }),
    Array.flatMap((statement) => {
      return Match.value(statement).pipe(
        Match.withReturnType<readonly Definition[]>(),
        Match.discriminator('type')('VariableDeclaration', ({ declarations }) => {
          return Array.filter(declarations, ({ id }) => {
            return Option.contains(identifierName(id), name);
          });
        }),
        Match.when(isFunctionDeclaration, (declared) => {
          return [declared];
        }),
        Match.orElse(() => {
          return [];
        }),
      );
    }),
  );
};
