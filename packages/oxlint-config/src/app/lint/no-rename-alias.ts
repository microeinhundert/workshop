import { Array, Function, Match, Option, pipe, Predicate, Record, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isDeprecated } from '../../shared/lib/deprecated-doc.ts';
import { packageReferences, referencePath } from '../../shared/lib/references.ts';

/**
 * The dotted name an expression spells when it is an identifier or a non-computed member chain of identifiers, such as
 * `Number.MAX_SAFE_INTEGER`.
 */
const expressionName = (expression: ESTree.Expression): Option.Option<string> => {
  return Match.value(expression).pipe(
    Match.withReturnType<Option.Option<string>>(),
    Match.discriminator('type')('Identifier', ({ name }) => {
      return Option.some(name);
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      if (member.computed || member.property.type !== 'Identifier') {
        return Option.none();
      }

      const { name } = member.property;

      return Option.map(expressionName(member.object), (object) => {
        return `${object}.${name}`;
      });
    }),
    Match.orElse(Option.none<string>),
  );
};

/**
 * The dotted name a type name spells (`Ns.Type`).
 */
const typeName = (name: ESTree.TSTypeName): string => {
  return Match.value(name).pipe(
    Match.withReturnType<string>(),
    Match.discriminator('type')('TSQualifiedName', ({ left, right }) => {
      return `${typeName(left)}.${right.name}`;
    }),
    Match.discriminator('type')('Identifier', ({ name: identifier }) => {
      return identifier;
    }),
    Match.orElse(Function.constant('this')),
  );
};

/**
 * The names the default imports of CSS modules (`import styles from './x.module.css'`) bind.
 */
const styleImports = (program: ESTree.Program): readonly string[] => {
  return Array.flatMap(program.body, (statement) => {
    if (statement.type !== 'ImportDeclaration' || !pipe(statement.source.value, String.endsWith('.module.css'))) {
      return [];
    }

    return Array.flatMap(statement.specifiers ?? [], (specifier) => {
      if (specifier.type !== 'ImportDefaultSpecifier') {
        return [];
      }

      return [specifier.local.name];
    });
  });
};

/**
 * The module-scope declaration a statement is, or holds under `export`.
 */
const declarationOf = (statement: ESTree.ModuleDeclaration | ESTree.Statement): Option.Option<ESTree.Node> => {
  return Match.value(statement).pipe(
    Match.withReturnType<Option.Option<ESTree.Node>>(),
    Match.discriminator('type')('ExportNamedDeclaration', ({ declaration }) => {
      return Option.fromNullishOr(declaration);
    }),
    Match.orElse((other) => {
      return Option.some(other);
    }),
  );
};

/**
 * The exports of the installed Effect by module name (`Duration`), read once when the rule loads.
 */
const EFFECT_EXPORTS = await import('effect');

/**
 * What an initializer that names a member of one of Effect's modules (`Duration.minute`) is missing: the module and the
 * member, when the installed Effect does not export that member. Only a module that `effect` exports is checked, so a
 * path through anything else is never reported.
 */
interface MissingExport {
  readonly member: string;
  readonly module: string;
}

/**
 * Whether the installed Effect exports a module (a namespace object, not a function such as `pipe`) of that name but no
 * member of that name from it.
 */
const isMissing = ({ member, module }: MissingExport): boolean => {
  return Array.some(Record.toEntries(EFFECT_EXPORTS), ([name, exported]) => {
    if (name !== module || !Predicate.isObject(exported)) {
      return false;
    }

    return !Predicate.hasProperty(exported, member);
  });
};

/**
 * The missing export an initializer reads, when it reads a member the installed Effect does not export.
 */
const missingExport = (context: Context, initializer: ESTree.Expression): Option.Option<MissingExport> => {
  return pipe(
    referencePath(packageReferences(context.sourceCode, 'effect'), initializer),
    Option.map(String.split('.')),
    Option.filter(Predicate.isTupleOf(2)),
    Option.map(([module, member]): MissingExport => {
      return {
        member,
        module,
      };
    }),
    Option.filter(isMissing),
  );
};

/**
 * Reports a constant that only names another symbol: as a rename of it, or, where the symbol is a member of an Effect
 * module that the installed Effect does not export, as missing, since "use it directly" would send the author to a name
 * that does not exist.
 */
const reportAlias = (context: Context, declarator: ESTree.VariableDeclarator, target: string): void => {
  const missing = Option.flatMap(Option.fromNullishOr(declarator.init), (initializer) => {
    return missingExport(context, initializer);
  });

  if (Option.isSome(missing)) {
    context.report({
      data: {
        member: missing.value.member,
        module: missing.value.module,
      },
      messageId: 'missingExport',
      node: declarator,
    });

    return;
  }

  context.report({
    data: {
      target,
    },
    messageId: 'renameAlias',
    node: declarator,
  });
};

/**
 * Reports a constant of the module whose initializer only names another symbol, unless it is a member of a CSS module
 * import or carries a type annotation.
 */
const reportConstants = (context: Context, styles: readonly string[], declaration: ESTree.VariableDeclaration): void => {
  Array.forEach(declaration.declarations, (declarator) => {
    if (declarator.id.type !== 'Identifier' || Predicate.isNotNullish(declarator.id.typeAnnotation)) {
      return;
    }

    const target = pipe(
      Option.fromNullishOr(declarator.init),
      Option.flatMap(expressionName),
      Option.filter((name) => {
        return !Array.some(styles, (style) => {
          return pipe(name, String.startsWith(`${style}.`));
        });
      }),
    );

    Option.match(target, {
      onNone: Function.constVoid,
      onSome: (name) => {
        reportAlias(context, declarator, name);
      },
    });
  });
};

/**
 * Reports a type alias of the module that only refers to another type, with no type parameters and no type arguments.
 */
const reportTypeAlias = (context: Context, declaration: ESTree.TSTypeAliasDeclaration): void => {
  const { typeAnnotation } = declaration;

  if (typeAnnotation.type !== 'TSTypeReference' || Predicate.isNotNullish(typeAnnotation.typeArguments) || Predicate.isNotNullish(declaration.typeParameters)) {
    return;
  }

  context.report({
    data: {
      target: typeName(typeAnnotation.typeName),
    },
    messageId: 'renameAlias',
    node: declaration,
  });
};

/**
 * The words an import may not bind under their own name, so a renaming import of one resolves a clash with the
 * language.
 */
const RESERVED_WORDS: readonly string[] = [
  'break',
  'case',
  'catch',
  'class',
  'const',
  'continue',
  'debugger',
  'default',
  'delete',
  'do',
  'else',
  'enum',
  'export',
  'extends',
  'false',
  'finally',
  'for',
  'function',
  'if',
  'import',
  'in',
  'instanceof',
  'new',
  'null',
  'return',
  'super',
  'switch',
  'this',
  'throw',
  'true',
  'try',
  'typeof',
  'var',
  'void',
  'while',
  'with',
  'yield',
  'let',
  'static',
  'implements',
  'interface',
  'package',
  'private',
  'protected',
  'public',
  'await',
];

/**
 * Every name the file declares, in any scope: its imports, its module-scope declarations and every parameter or local
 * of a function or block, such as the `it` a `layer` callback takes.
 */
const declaredNames = (context: Context): readonly string[] => {
  return Array.flatMap(context.sourceCode.scopeManager.scopes, ({ variables }) => {
    return Array.map(variables, ({ name }) => {
      return name;
    });
  });
};

/**
 * Reports an import specifier that binds its export under another name when the file declares nothing else under the
 * original name and it is no keyword: the rename resolves no clash.
 */
const reportImports = (context: Context, taken: readonly string[], declaration: ESTree.ImportDeclaration): void => {
  Array.forEach(declaration.specifiers ?? [], (specifier) => {
    if (specifier.type !== 'ImportSpecifier' || specifier.imported.type !== 'Identifier') {
      return;
    }

    const { name } = specifier.imported;

    if (name === specifier.local.name || Array.contains(RESERVED_WORDS, name) || Array.contains(taken, name)) {
      return;
    }

    context.report({
      data: {
        target: name,
      },
      messageId: 'renameImport',
      node: specifier,
    });
  });
};

/**
 * Reports a module-scope declaration that only renames another symbol: `const X = Y;` or `const X = Y.z.w;` (an
 * initializer that is an identifier or a member chain of identifiers, with no call, assertion or literal), and
 * `type X = Y;` or `type X = Ns.Y;` (a reference without type arguments, the alias itself without type parameters). The
 * second name makes the reader look the first one up and costs a hop in every search; use the original symbol where it
 * is needed. A `@deprecated` JSDoc excuses a kept old name. A member access on the default import of a CSS module
 * (`const CONTROL = styles.control`) is not reported: it is the package's public name for a scoped class. Nor is a
 * constant with a type annotation (`const X: Narrow = Y`), which gives the value another type. Declarations inside
 * functions and blocks, and ambient ones, are not module scope and not reported. A renaming import
 * (`import { Effect as Fx }`) is the same alias, reported unless the original name is declared elsewhere in the file,
 * in any scope, or is a keyword (`import { void as run }`, `import { Button as KitButton }` beside a local `Button`). A
 * constant bound to a member that the installed Effect does not export from one of its modules (`Duration.minute`) is
 * reported once as missing, naming the member, not as a rename: "use it directly" would send the author to a name that
 * does not exist, and the type check and `import/namespace` report the same name besides.
 */
export const noRenameAlias = defineRule({
  create: (context) => {
    return {
      Program: (program) => {
        const styles = styleImports(program);

        const kept = Array.filter(program.body, Predicate.not(isDeprecated(context)));
        const declarations = pipe(kept, Array.map(declarationOf), Array.getSomes);
        const taken = declaredNames(context);

        Array.forEach(declarations, (declaration) => {
          if (declaration.type === 'ImportDeclaration') {
            reportImports(context, taken, declaration);
          }

          if (declaration.type === 'VariableDeclaration' && declaration.kind === 'const' && !Predicate.isTruthy(declaration.declare)) {
            reportConstants(context, styles, declaration);
          }

          if (declaration.type === 'TSTypeAliasDeclaration' && !Predicate.isTruthy(declaration.declare)) {
            reportTypeAlias(context, declaration);
          }
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow a module-scope declaration that only renames another symbol.',
    },
    messages: {
      missingExport: '`{{module}}.{{member}}` does not exist: the installed Effect exports no `{{member}}` from `{{module}}`. Look the name up in `node_modules/effect/src/{{module}}.ts`.',
      renameAlias: 'This declaration only renames `{{target}}`. Use `{{target}}` directly.',
      renameImport: 'This import renames `{{target}}` though nothing else in the file is named `{{target}}`. Import it under its own name.',
    },
    type: 'suggestion',
  },
});
