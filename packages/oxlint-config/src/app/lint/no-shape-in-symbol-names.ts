import { Array, Function, Match, Option, pipe, String } from 'effect';
import { defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import type { IdentifierNode } from '../../shared/lib/node-types.ts';
import { isImportBinding, resolveVariable } from '../../shared/lib/scope.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The identifier a callee starts from, through member accesses,
 * calls and TypeScript wrappers (`z.object` starts from `z`).
 */
const calleeRoot = (node: ESTree.Node): Option.Option<IdentifierNode> => {
  return Match.value(unwrapSyntax(node)).pipe(
    Match.withReturnType<Option.Option<IdentifierNode>>(),
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.some(identifier);
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return calleeRoot(member.object);
    }),
    Match.discriminator('type')('CallExpression', (call) => {
      return calleeRoot(call.callee);
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Whether an identifier reads a binding this module does not define: an import, or a global that no declaration binds.
 */
const isForeignBinding = (sourceCode: SourceCode, identifier: IdentifierNode): boolean => {
  return Option.isNone(resolveVariable(sourceCode, identifier)) || isImportBinding(sourceCode, identifier);
};

/**
 * Whether an object literal is passed straight to a function another module or the platform defines, as its options.
 */
const isForeignOptions = (sourceCode: SourceCode, object: ESTree.Node): boolean => {
  return Match.value(object.parent).pipe(
    Match.discriminator('type')('CallExpression', 'NewExpression', (call) => {
      return (
        Array.some(call.arguments, (argument) => {
          return argument === object;
        }) &&
        Option.exists(calleeRoot(call.callee), (root) => {
          return isForeignBinding(sourceCode, root);
        })
      );
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a property key names a member another value owns: the key of a destructuring pattern
 * (`{ shape: fields }`), or an option key of a foreign function's options object (`z.object({ shape: … })`).
 * A shorthand property's value is the local binding, still checked as its own node.
 */
const isForeignKey = (sourceCode: SourceCode, node: ESTree.Node, property: ESTree.Node): boolean => {
  return Match.value(property).pipe(
    Match.discriminator('type')('Property', (owner) => {
      if (owner.key !== node || owner.value === node || owner.computed) {
        return false;
      }

      return owner.parent.type === 'ObjectPattern' || isForeignOptions(sourceCode, owner.parent);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an identifier names something another module or value owns rather than a symbol this code
 * names: a statically accessed member (`owner.shape`), the imported name of an import specifier
 * (`import { shape as fields }`; the local binding is checked as its own node), the right side of a
 * qualified type name (`Schema.shape`), a destructured key, or an option key of a foreign call.
 */
const isForeignName = (sourceCode: SourceCode, node: ESTree.Node): boolean => {
  return Option.exists(Option.fromNullishOr(node.parent), (parent) => {
    return Match.value(parent).pipe(
      Match.discriminator('type')('MemberExpression', (member) => {
        return member.property === node && !member.computed;
      }),
      Match.discriminator('type')('ImportSpecifier', (specifier) => {
        return specifier.imported === node && specifier.local !== node;
      }),
      Match.discriminator('type')('TSQualifiedName', (qualified) => {
        return qualified.right === node;
      }),
      Match.orElse((other) => {
        return isForeignKey(sourceCode, node, other);
      }),
    );
  });
};

/**
 * Term that describes structure rather than ownership, banned case-insensitively in symbol names.
 */
const FORBIDDEN_SYMBOL_NAME = 'shape';

/**
 * Identifier-like nodes whose `name` is a symbol name.
 */
type NamedNode = ESTree.Node & {
  readonly name: string;
};

/**
 * Whether a symbol name contains the forbidden term in any letter case.
 */
const containsForbiddenSymbolName = (name: string): boolean => {
  return pipe(String.toLowerCase(name), String.includes(FORBIDDEN_SYMBOL_NAME));
};

/**
 * Bans the case-insensitive substring "shape" in every JavaScript and TypeScript symbol name. The constant is not the
 * rule's name in camel case, as every other rule's is, since that name holds the term the rule bans.
 */
export const noForbiddenTermInSymbolNames = defineRule({
  create: (context) => {
    /**
     * Reports a symbol that this code names with the forbidden term; a name another module or value owns is left alone.
     */
    const reportForbiddenSymbolName = (node: NamedNode) => {
      if (!containsForbiddenSymbolName(node.name) || isForeignName(context.sourceCode, node)) {
        return;
      }

      context.report({
        data: {
          name: node.name,
        },
        messageId: 'forbiddenSymbolName',
        node,
      });
    };

    return {
      Identifier: reportForbiddenSymbolName,
      JSXIdentifier: reportForbiddenSymbolName,
      PrivateIdentifier: reportForbiddenSymbolName,
    };
  },
  meta: {
    docs: {
      description: 'Disallow the case-insensitive substring "shape" in JavaScript, TypeScript, private, and JSX symbol names.',
    },
    messages: {
      forbiddenSymbolName: 'Rename symbol "{{name}}" for its domain role; "shape" describes structure rather than ownership.',
    },
    type: 'problem',
  },
});
