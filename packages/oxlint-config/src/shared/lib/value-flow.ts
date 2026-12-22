import { Array, Data, Function, HashSet, Match, Option, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isAssertion } from './assertion-calls.ts';
import { holdsNode } from './child-nodes.ts';
import { readsOfDeclared } from './declared-reads.ts';
import { enclosingBoundary } from './function-boundary.ts';
import { isNodeOfType, isRuntimeFunction } from './node-types.ts';
import { isReferenceStartingWith, isReferenceTo, type References } from './references.ts';
import { resolveVariable } from './scope.ts';

/**
 * The owners and prefixes of the functions that only print what they are given.
 */
const PRINTERS = ['console.', 'Console.', 'Effect.log'];

/**
 * The declarations that hand what is written in them to other modules.
 */
const EXPORTS: HashSet.HashSet<string> = HashSet.make('ExportDefaultDeclaration', 'ExportNamedDeclaration');

/**
 * How many names a value is followed through, which ends a constant or a function that reads itself.
 */
const NAME_LIMIT = 5;

/**
 * Where the value of an expression goes next: into an assertion or code that may assert it, or on to other places of
 * the file, by a name of its own or not; no place when it is printed or dropped.
 */
type Destination = Data.TaggedEnum<{
  readonly Asserted: {
    readonly [Key in never]: never;
  };
  readonly Places: {
    readonly named: boolean;
    readonly nodes: readonly ESTree.Node[];
  };
}>;

/**
 * Constructors and the exhaustive matcher for {@link Destination}.
 */
const { $match: matchDestination, Asserted, Places } = Data.taggedEnum<Destination>();

/**
 * The destination of a value that goes on to one place.
 */
const goesTo = (node: ESTree.Node): Destination => {
  return Places({
    named: false,
    nodes: [node],
  });
};

/**
 * The destination of a value that is printed or dropped.
 */
const isDropped = (): Destination => {
  return Places({
    named: false,
    nodes: [],
  });
};

/**
 * Whether a callee only prints what it is given.
 */
const isPrinter = (references: References, callee: ESTree.Node): boolean => {
  return Array.some(PRINTERS, (prefix) => {
    return isReferenceStartingWith(references, callee, prefix);
  });
};

/**
 * Whether a callee may assert what it is given: an assertion, or a function of the file or an import named on its own,
 * as a helper of the test and those of `@effect/vitest/utils` are. A global such as `String` asserts nothing.
 */
const mayAssert = (references: References, callee: ESTree.Node): boolean => {
  if (isAssertion(references, callee)) {
    return true;
  }

  if (callee.type !== 'Identifier' || isReferenceTo(references, callee, ['pipe'])) {
    return false;
  }

  return Option.exists(resolveVariable(references.sourceCode, callee), ({ defs }) => {
    return Array.isReadonlyArrayNonEmpty(defs);
  });
};

/**
 * Whether a call is given a function that asserts, as `Array.forEach(reasons, (reason) => { assert.isTrue(…); })`.
 */
const isGivenAssertion = (references: References, { arguments: args }: ESTree.CallExpression): boolean => {
  return Array.some(Array.filter(args, isRuntimeFunction), (callback) => {
    return holdsNode(callback, references.sourceCode.visitorKeys, (node) => {
      return node.type === 'CallExpression' && isAssertion(references, node.callee);
    });
  });
};

/**
 * Where what a declaration declares is read, or that another module reads it: it is exported where it is written.
 */
const destinationOfDeclared = ({ sourceCode }: References, declaration: ESTree.Node, { parent }: ESTree.Node): Destination => {
  if (Predicate.isNotNullish(parent) && HashSet.has(EXPORTS, parent.type)) {
    return Asserted();
  }

  return Places({
    named: true,
    nodes: readsOfDeclared(sourceCode, declaration),
  });
};

/**
 * Where the value of a node goes that a call is given, or that a call calls: `later` of `later()` gives the call its
 * value.
 */
const destinationInCall = (references: References, call: ESTree.CallExpression, node: ESTree.Node): Destination => {
  if (isPrinter(references, call.callee)) {
    return isDropped();
  }

  if (isGivenAssertion(references, call)) {
    return Asserted();
  }

  if (call.callee !== node && mayAssert(references, call.callee)) {
    return Asserted();
  }

  return goesTo(call);
};

/**
 * Where the value of a node goes from the node around it. A returned value goes where the function goes that returns
 * it.
 */
const destinationOf = (references: References, node: ESTree.Node, parent: ESTree.Node): Destination => {
  return Match.value(parent).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return destinationInCall(references, call, node);
    }),
    Match.discriminator('type')('VariableDeclarator', (declarator) => {
      return destinationOfDeclared(references, declarator, declarator.parent);
    }),
    Match.discriminator('type')('ReturnStatement', (returned) => {
      const fn = enclosingBoundary(returned);

      return Option.match(Option.liftPredicate(fn, isNodeOfType('FunctionDeclaration')), {
        onNone: () => {
          return goesTo(fn);
        },
        onSome: (declaration) => {
          return destinationOfDeclared(references, declaration, declaration);
        },
      });
    }),
    Match.discriminator('type')('AssignmentExpression', 'ExportDefaultDeclaration', 'ExportSpecifier', 'IfStatement', 'SwitchStatement', () => {
      return Asserted();
    }),
    Match.discriminator('type')('BlockStatement', 'ExpressionStatement', 'Program', isDropped),
    Match.orElse(goesTo),
  );
};

/**
 * Whether the value of an expression reaches an assertion, itself or through constants and functions of the test that
 * give it, a condition the test branches on, a function that may assert or a function another module calls. What is
 * only printed, dropped or held by a function nothing calls reaches none.
 */
export const reachesAssertion = (references: References, node: ESTree.Node, names = 0): boolean => {
  const { parent } = node;

  if (Predicate.isNullish(parent) || names > NAME_LIMIT) {
    return false;
  }

  return matchDestination(destinationOf(references, node, parent), {
    Asserted: Function.constTrue,
    Places: ({ named, nodes }) => {
      return Array.some(nodes, (place) => {
        return reachesAssertion(references, place, named ? names + 1 : names);
      });
    },
  });
};
