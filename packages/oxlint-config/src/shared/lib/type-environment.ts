import { Array, Match, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { createTypeAliasEnvironment, type TypeAliasEnvironment } from './type-alias-resolution.ts';

/**
 * Module-level interfaces by name, with the lexical type aliases and type bindings of a program.
 */
export interface TypeEnvironment {
  readonly interfaces: Readonly<Record<string, Array.NonEmptyReadonlyArray<ESTree.TSInterfaceDeclaration>>>;
  readonly typeAliases: TypeAliasEnvironment;
}

/**
 * Declaration a module-level statement introduces, looking through `export` and `export default`.
 */
const declaredNode = (statement: ESTree.Statement): Option.Option<ESTree.Node> => {
  if (statement.type === 'ExportNamedDeclaration' || statement.type === 'ExportDefaultDeclaration') {
    return Option.fromNullishOr(statement.declaration);
  }

  return Option.some(statement);
};

/**
 * Interface a module-level statement declares, if it declares one.
 */
const declaredInterface = (statement: ESTree.Statement): Option.Option<ESTree.TSInterfaceDeclaration> => {
  return Option.flatMap(declaredNode(statement), (node) => {
    return Match.value(node).pipe(
      Match.discriminator('type')('TSInterfaceDeclaration', (declaration) => {
        return Option.some(declaration);
      }),
      Match.orElse(() => {
        return Option.none();
      }),
    );
  });
};

/**
 * Type environment of a program: its module-level interfaces and its lexical type aliases.
 */
export const createTypeEnvironment = (program: ESTree.Program, visitorKeys: Readonly<Record<string, readonly string[]>>): TypeEnvironment => {
  const interfaces = Array.getSomes(Array.map(program.body, declaredInterface));

  return {
    interfaces: Array.groupBy(interfaces, (declaration) => {
      return declaration.id.name;
    }),
    typeAliases: createTypeAliasEnvironment(program, visitorKeys),
  };
};
