import { Array, Function, HashSet, Match, Option, pipe, Predicate, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * Expression types that create a function value directly.
 * A constant initialized with one of them is a function and needs a comment at any depth.
 */
const FUNCTION_TYPES = HashSet.make('ArrowFunctionExpression', 'FunctionExpression');

/**
 * Factories that return a new function, called by their qualified name (`Effect.fn(...)`, `clientEntry(...)`).
 */
const FUNCTION_FACTORIES = HashSet.make('clientEntry', 'Effect.fn', 'Effect.fnUntraced');

/**
 * Qualified name of a static member reference (`Effect.fn`), or none when either side is not a plain name.
 */
const memberName = (member: ESTree.MemberExpression): Option.Option<string> => {
  if (member.object.type !== 'Identifier' || member.property.type !== 'Identifier') {
    return Option.none();
  }

  return Option.some(`${member.object.name}.${member.property.name}`);
};

/**
 * Qualified name of a callee (`clientEntry`, `Effect.fn`), or none when it is not a plain or static member reference.
 */
const calleeName = (callee: ESTree.Expression): Option.Option<string> => {
  return Match.value(callee).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.some(identifier.name);
    }),
    Match.discriminator('type')('MemberExpression', memberName),
    Match.orElse(Option.none<string>),
  );
};

/**
 * Whether a call argument is a generator function expression.
 */
const isGeneratorExpression = (argument: ESTree.Argument): boolean => {
  return argument.type === 'FunctionExpression' && argument.generator;
};

/**
 * Whether a call argument is a function expression, and a generator when `generatorOnly` is set.
 */
const isFunctionArgument = (argument: ESTree.Argument | undefined, generatorOnly: boolean): boolean => {
  if (Predicate.isUndefined(argument) || !HashSet.has(FUNCTION_TYPES, argument.type)) {
    return false;
  }

  return !generatorOnly || isGeneratorExpression(argument);
};

/**
 * Whether a call wraps a function into a new one.
 * That is a curried wrapper applied to a function (`Effect.fn('name')(function* ...)`), any call taking a generator,
 * or a known factory. Other calls produce values, even when they take a callback (`items.some((item) => ...)`).
 */
const isFunctionWrapper = (call: ESTree.CallExpression): boolean => {
  const lastArgument = Option.getOrUndefined(Array.last(call.arguments));

  if (call.callee.type === 'CallExpression' && isFunctionArgument(lastArgument, false)) {
    return true;
  }

  if (isFunctionArgument(lastArgument, true)) {
    return true;
  }

  return Option.exists(calleeName(call.callee), (name) => {
    return HashSet.has(FUNCTION_FACTORIES, name);
  });
};

/**
 * Whether an initializer defines a function, either as a function expression or through a function wrapper.
 * Missing initializers (`let value;`, `declare readonly field`) never define one.
 */
const isFunctionValue = (node: ESTree.Expression | null): boolean => {
  if (Predicate.isNull(node)) {
    return false;
  }

  if (HashSet.has(FUNCTION_TYPES, node.type)) {
    return true;
  }

  return Match.value(node).pipe(Match.discriminator('type')('CallExpression', isFunctionWrapper), Match.orElse(Function.constFalse));
};

/**
 * Whether a variable declaration sits at module level, optionally behind `export`.
 * Module-level constants need a comment even when they hold plain data.
 */
const isModuleLevel = (declaration: ESTree.VariableDeclaration): boolean => {
  return Match.value(declaration.parent).pipe(
    Match.discriminator('type')('ExportNamedDeclaration', (exported) => {
      return exported.parent.type === 'Program';
    }),
    Match.discriminator('type')('Program', Function.constTrue),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The declarations that export the declaration they wrap, whose comment sits above the `export`.
 */
const EXPORT_DECLARATIONS = HashSet.make('ExportNamedDeclaration', 'ExportDefaultDeclaration');

/**
 * The statement a comment must precede: the declaration itself, or its `export` wrapper when it has one.
 * The comment of `export const x = ...` sits before `export`, not before `const`.
 */
const commentTarget = (node: ESTree.Node): ESTree.Node => {
  const exported = Option.filter(Option.fromNullishOr(node.parent), (parent) => {
    return HashSet.has(EXPORT_DECLARATIONS, parent.type);
  });

  return Option.getOrElse(exported, Function.constant(node));
};

/**
 * Whether the text of a block comment starts like a JSDoc comment and spans more than one line.
 */
const isJsdocText: Predicate.Predicate<string> = pipe(String.startsWith('*'), Predicate.and(String.includes('\n')));

/**
 * Whether a comment is a multiline JSDoc-style block (`/** ... *\/` spanning more than one line).
 * Single-line `/** ... *\/` comments are rejected so every description has room for a full sentence.
 */
const isMultilineBlockComment = (comment: ESTree.Comment): boolean => {
  return comment.type === 'Block' && isJsdocText(comment.value);
};

/**
 * Builds the check that reports a node whose directly preceding comment is missing or not a multiline block
 * comment.
 */
const commentRequirement = (context: Context) => {
  return (node: ESTree.Node) => {
    const target = commentTarget(node);

    if (Option.exists(Array.last(context.sourceCode.getCommentsBefore(target)), isMultilineBlockComment)) {
      return;
    }

    context.report({
      messageId: 'missing',
      node: target,
    });
  };
};

/**
 * Requires a multiline `/** ... *\/` block comment on every function, class, method, interface, type alias, enum and
 * module-level constant.
 */
export const requireBlockComments = defineRule({
  create: (context) => {
    const requireComment = commentRequirement(context);

    return {
      ClassDeclaration: requireComment,
      FunctionDeclaration: requireComment,
      MethodDefinition: requireComment,
      PropertyDefinition: (property) => {
        if (isFunctionValue(property.value)) {
          requireComment(property);
        }
      },
      TSEnumDeclaration: requireComment,
      TSInterfaceDeclaration: requireComment,
      TSTypeAliasDeclaration: requireComment,
      VariableDeclaration: (declaration) => {
        const definesFunction = Array.some(declaration.declarations, (declarator) => {
          return isFunctionValue(declarator.init);
        });

        if (isModuleLevel(declaration) || definesFunction) {
          requireComment(declaration);
        }
      },
    };
  },
  meta: {
    messages: {
      missing: 'Document every function, class, method, interface, type alias, enum and module-level constant with a multiline /** ... */ block comment.',
    },
  },
});
