import { Array, Match, Option } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { createTypeAliasEnvironment, type TypeAliasEnvironment } from './type-alias-resolution.ts';

/**
 * Module-level interfaces by name, with the lexical type aliases and type bindings of a program.
 */
export interface TypeEnvironment {
  readonly interfaces: {
    readonly [key: string]: readonly [ESTree.TSInterfaceDeclaration, ...ESTree.TSInterfaceDeclaration[]];
  };
  readonly sourceCode: SourceCode;
  readonly typeAliases: TypeAliasEnvironment;
}

/**
 * Declaration a module-level statement introduces, looking through `export` and `export default`.
 */
export const declaredNode = (statement: ESTree.Node): Option.Option<ESTree.Node> => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('ExportNamedDeclaration', 'ExportDefaultDeclaration', ({ declaration }) => {
      return Option.fromNullishOr<ESTree.Node | null>(declaration);
    }),
    Match.orElse((other) => {
      return Option.some<ESTree.Node>(other);
    }),
  );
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
export const createTypeEnvironment = (sourceCode: SourceCode): TypeEnvironment => {
  const interfaces = Array.getSomes(Array.map(sourceCode.ast.body, declaredInterface));

  return {
    interfaces: Array.groupBy(interfaces, (declaration) => {
      return declaration.id.name;
    }),
    sourceCode,
    typeAliases: createTypeAliasEnvironment(sourceCode.ast, sourceCode.visitorKeys),
  };
};
