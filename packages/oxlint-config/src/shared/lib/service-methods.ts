import { Array, Option, pipe, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isEffectFnCall } from './effect-fn-body.ts';
import { ancestorsInLayer } from './layer-constructions.ts';
import { isNodeOfType, isRuntimeFunction, listContainsNode, parentOfType, type PropertyNode } from './node-types.ts';
import { referencePath, type References } from './references.ts';
import { staticKeyName } from './static-name.ts';

/**
 * The functions of Effect that take a service's value: those of `Layer` and `Context`, and the `of` of a service.
 */
const SERVICE_TAKER = /^(?:Context|Layer)\.|\.of$/u;

/**
 * How many functions of the layer a use is followed through, which ends two that call each other.
 */
const USE_LIMIT = 4;

/**
 * Whether a call hands its arguments to a function of Effect that runs them, not to one that takes a service's value.
 */
const runsItsHandlers = (references: References, call: ESTree.CallExpression): boolean => {
  return Option.exists(referencePath(references, call.callee), (path) => {
    return !SERVICE_TAKER.test(path);
  });
};

/**
 * Whether a node is a property of the object of a service, not of the handlers of a function of Effect that the layer
 * runs (`Effect.matchEffect(effect, { onSuccess })`). A function of `Layer` or `Context`, a service's `of` or a
 * `return` takes the object of a service.
 */
const isServiceProperty = (references: References, node: ESTree.Node): node is PropertyNode => {
  if (node.type !== 'Property' || node.parent.type !== 'ObjectExpression') {
    return false;
  }

  const { parent } = node.parent;

  return parent.type !== 'CallExpression' || !runsItsHandlers(references, parent);
};

/**
 * Whether a node is a function or a call of `Effect.fn`, which makes one.
 */
const isFunctionValue = (references: References, node: ESTree.Node | null): boolean => {
  if (Predicate.isNull(node)) {
    return false;
  }

  return isRuntimeFunction(node) || isEffectFnCall(references, node);
};

/**
 * Whether a node is a function the code names: a function declaration, or a variable that holds a function.
 */
const isNamedFunction = (references: References, node: ESTree.Node): boolean => {
  if (node.type !== 'VariableDeclarator') {
    return node.type === 'FunctionDeclaration';
  }

  return node.id.type === 'Identifier' && isFunctionValue(references, node.init);
};

/**
 * The places that read what a declaration names, not the parameters of a function it declares.
 */
const usesOf = (references: References, declaration: ESTree.Node): readonly ESTree.Node[] => {
  return pipe(
    references.sourceCode.getDeclaredVariables(declaration),
    Array.filter(({ defs }) => {
      return Array.some(defs, ({ type }) => {
        return type === 'FunctionName' || type === 'Variable';
      });
    }),
    Array.flatMap((variable) => {
      return variable.references;
    }),
    Array.flatMap((reference) => {
      if (!reference.isRead()) {
        return [];
      }

      return [reference.identifier];
    }),
  );
};

/**
 * Whether a method or a function is run where it is read: it is called, or handed to a function of Effect that runs it.
 */
const isRunThere = (references: References, read: ESTree.Node): boolean => {
  return Option.exists(parentOfType(read, 'CallExpression'), (call) => {
    if (call.callee === read) {
      return true;
    }

    return listContainsNode(call.arguments, read) && runsItsHandlers(references, call);
  });
};

/**
 * The `const` that holds the object of a property, written out or given to a call (`const service = Jobs.of({ … })`).
 */
const objectDeclarator = ({ parent: object }: PropertyNode): Option.Option<ESTree.VariableDeclarator> => {
  const { parent } = object;
  const holder = Predicate.isNotNullish(parent) && parent.type === 'CallExpression' ? parent.parent : parent;

  return Option.filter(Option.fromNullishOr(holder), isNodeOfType('VariableDeclarator'));
};

/**
 * The members of the object of a property that read it: `service.start` for `const service = Jobs.of({ start })`. A
 * function taken out of its object is not followed.
 */
const membersOf = (references: References, property: PropertyNode): readonly ESTree.Node[] => {
  return pipe(
    Option.toArray(objectDeclarator(property)),
    Array.flatMap((declarator) => {
      return usesOf(references, declarator);
    }),
    Array.flatMap((use) => {
      return Option.toArray(parentOfType(use, 'MemberExpression'));
    }),
    Array.filter((member) => {
      const name = staticKeyName({
        computed: member.computed,
        key: member.property,
      });

      return Option.exists(name, (written) => {
        return Option.contains(staticKeyName(property), written);
      });
    }),
  );
};

/**
 * Whether the code around a service leaves a property of its object to the callers: no member of the object is run
 * outside what they run, which the given predicate tells of a place.
 */
const isLeftToCallers = (references: References, property: PropertyNode, isInside: Predicate.Predicate<ESTree.Node>): boolean => {
  return !Array.some(membersOf(references, property), (member) => {
    return isRunThere(references, member) && !isInside(member);
  });
};

/**
 * Whether the callers of a service run what a node holds, not the code around the service: a method of the object of
 * the service that this code does not run itself (`yield* handlers.onChange(first)`), or a function it names of which
 * every use is such a method (`Jobs.of({ start })`, the form Effect documents) or is inside one.
 */
const isRunByCallers = (references: References, node: ESTree.Node, uses = 0): boolean => {
  if (uses > USE_LIMIT) {
    return true;
  }

  /**
   * Whether a place is inside something the callers run.
   */
  const isInside = (place: ESTree.Node): boolean => {
    return Array.some(ancestorsInLayer(references, place), (ancestor) => {
      return isRunByCallers(references, ancestor, uses + 1);
    });
  };

  if (isServiceProperty(references, node)) {
    return isFunctionValue(references, node.value) && isLeftToCallers(references, node, isInside);
  }

  const places = isNamedFunction(references, node) ? usesOf(references, node) : [];

  if (Array.isReadonlyArrayEmpty(places)) {
    return false;
  }

  return Array.every(places, (use) => {
    const { parent } = use;

    if (Predicate.isNotNullish(parent) && isServiceProperty(references, parent)) {
      return isLeftToCallers(references, parent, isInside);
    }

    return isInside(use);
  });
};

/**
 * The function that holds a node and that the callers of a service run ({@link isRunByCallers}), in their fiber and
 * their scope: the innermost one inside the layer that makes the service.
 */
export const callersFunctionAround = (references: References, node: ESTree.Node): Option.Option<ESTree.Node> => {
  return Array.findFirst(ancestorsInLayer(references, node), (ancestor) => {
    return isRunByCallers(references, ancestor);
  });
};
