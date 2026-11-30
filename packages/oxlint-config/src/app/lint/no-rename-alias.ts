import { Array, Function, Match, Option, pipe, Predicate, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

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

    if (Option.isNone(target)) {
      return;
    }

    context.report({
      data: {
        target: target.value,
      },
      messageId: 'renameAlias',
      node: declarator,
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
 * Reports a module-scope declaration that only renames another symbol: `const X = Y;` or `const X = Y.z.w;` (an
 * initializer that is an identifier or a member chain of identifiers, with no call, assertion or literal), and
 * `type X = Y;` or `type X = Ns.Y;` (a reference without type arguments, the alias itself without type parameters). The
 * second name makes the reader look the first one up and costs a hop in every search; use the original symbol where it
 * is needed. A member access on the default import of a CSS module (`const CONTROL = styles.control`) is not reported:
 * it is the package's public name for a scoped class. Nor is a constant with a type annotation (`const X: Narrow = Y`),
 * which gives the value another type. Declarations inside functions and blocks, and ambient ones, are not module scope
 * and not reported.
 */
export const noRenameAlias = defineRule({
  create: (context) => {
    return {
      Program: (program) => {
        const styles = styleImports(program);

        const declarations = pipe(program.body, Array.map(declarationOf), Array.getSomes);

        Array.forEach(declarations, (declaration) => {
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
      renameAlias: 'This declaration only renames `{{target}}`. Use `{{target}}` directly.',
    },
    type: 'suggestion',
  },
});
