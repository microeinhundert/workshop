import { Array, Function, Match, Option } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { type IdentifierNode, resolveVariable } from './scope.ts';

/**
 * The identifier a callee starts from, through member accesses, calls and TypeScript wrappers (`z.object` starts from `z`).
 */
const calleeRoot = (node: ESTree.Node): Option.Option<IdentifierNode> => {
  return Match.value(node).pipe(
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
    Match.discriminator('type')('TSAsExpression', 'TSSatisfiesExpression', 'TSNonNullExpression', 'ParenthesizedExpression', (wrapped) => {
      return calleeRoot(wrapped.expression);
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
  return Option.match(resolveVariable(sourceCode, identifier), {
    onNone: Function.constTrue,
    onSome: (variable) => {
      return Array.every(variable.defs, (definition) => {
        return definition.type === 'ImportBinding';
      });
    },
  });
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
 * Whether a property key names a member another value owns: the key of a destructuring pattern (`{ shape: fields }`), or
 * an option key of a foreign function's options object (`z.object({ shape: … })`). A shorthand property's value is the
 * local binding, still checked as its own node.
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
 * Whether an identifier names something another module or value owns rather than a symbol this code names: a statically
 * accessed member (`owner.shape`), the imported name of an import specifier (`import { shape as fields }`; the local
 * binding is checked as its own node), the right side of a qualified type name (`Schema.shape`), a destructured key, or
 * an option key of a foreign call.
 */
export const isForeignName = (sourceCode: SourceCode, node: ESTree.Node): boolean => {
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
