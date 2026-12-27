import { Array, Function, HashSet, Match, Option, pipe, Predicate, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { EFFECT_FN_CONSTRUCTORS } from '../../shared/lib/effect/effect-fn-body.ts';

/**
 * Expression types that create a function value directly.
 * A constant initialized with one of them is a function and needs a comment at any depth.
 */
const FUNCTION_TYPES = HashSet.make('ArrowFunctionExpression', 'FunctionExpression');

/**
 * Factories that return a new function, called by their qualified name (`Effect.fn(...)`, `clientEntry(...)`).
 */
const FUNCTION_FACTORIES = HashSet.fromIterable(['clientEntry', ...EFFECT_FN_CONSTRUCTORS]);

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
 * The asterisks and white space a JSDoc comment is framed with, which leave nothing of an empty one (`/**\n *\/`).
 */
const JSDOC_FRAME = /[\s*]/gu;

/**
 * Whether the text of a block comment says something beyond its frame of asterisks and white space.
 */
const hasDescription = (text: string): boolean => {
  return pipe(text, String.replaceAll(JSDOC_FRAME, ''), String.isNonEmpty);
};

/**
 * Whether the text of a block comment starts like a JSDoc comment, spans more than one line and says something.
 */
const isJsdocText: Predicate.Predicate<string> = pipe(String.startsWith('*'), Predicate.and(String.includes('\n')), Predicate.and(hasDescription));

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
      data: {
        signature: pipe(context.sourceCode.getText(node), String.split('\n'), Array.headNonEmpty, String.trim),
      },
      messageId: 'missing',
      node: target,
    });
  };
};

/**
 * Whether a default export is a function value: `export default () => …` or a function wrapper. A default-exported
 * function or class declaration is checked as the declaration it is.
 */
const isDefaultFunction = (exported: ESTree.ExportDefaultDeclaration): boolean => {
  return Match.value(exported.declaration).pipe(Match.discriminator('type')('ArrowFunctionExpression', 'FunctionExpression', 'CallExpression', isFunctionValue), Match.orElse(Function.constFalse));
};

/**
 * Whether a class field holds a function.
 */
const isFunctionProperty = (property: ESTree.PropertyDefinition): boolean => {
  return isFunctionValue(property.value);
};

/**
 * Whether a function signature is a `declare function`, rather than an overload signature above its implementation.
 */
const isAmbientFunction = (declaration: ESTree.Function): boolean => {
  return declaration.declare === true;
};

/**
 * Whether a variable declaration needs a comment: it sits at module level or defines a function.
 */
const needsDeclarationComment = (declaration: ESTree.VariableDeclaration): boolean => {
  const definesFunction = Array.some(declaration.declarations, (declarator) => {
    return isFunctionValue(declarator.init);
  });

  return isModuleLevel(declaration) || definesFunction;
};

/**
 * Requires a multiline `/** ... *\/` block comment that says something on every function, class, method, interface,
 * type alias, enum and module-level constant, including a default-exported function value and a `declare function`.
 */
export const requireBlockComments = defineRule({
  create: (context) => {
    const requireComment = commentRequirement(context);

    /**
     * The check that requires a comment on a node only when it needs one.
     */
    const requireWhen = <Checked extends ESTree.Node>(needsComment: Predicate.Predicate<Checked>) => {
      return (node: Checked) => {
        if (needsComment(node)) {
          requireComment(node);
        }
      };
    };

    return {
      ClassDeclaration: requireComment,
      ExportDefaultDeclaration: requireWhen(isDefaultFunction),
      FunctionDeclaration: requireComment,
      MethodDefinition: requireComment,
      PropertyDefinition: requireWhen(isFunctionProperty),
      TSDeclareFunction: requireWhen(isAmbientFunction),
      TSEnumDeclaration: requireComment,
      TSInterfaceDeclaration: requireComment,
      TSTypeAliasDeclaration: requireComment,
      VariableDeclaration: requireWhen(needsDeclarationComment),
    };
  },
  meta: {
    docs: {
      description: 'Require a multiline JSDoc block comment on every function, class, method, interface, type alias, enum and module-level constant.',
    },
    messages: {
      missing: '`{{signature}}` needs a multiline /** ... */ block comment: every function, class, method, interface, type alias, enum and module-level constant has one, nested functions included.',
    },
    type: 'suggestion',
  },
});
