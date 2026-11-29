import { Array, Function, Match, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { childNodes, type VisitorKeys } from './child-nodes.ts';

/**
 * Names that `infer` clauses anywhere inside a type introduce.
 */
const inferredTypeParameterNames = (node: ESTree.Node, visitorKeys: VisitorKeys): readonly string[] => {
  const descendantNames = Array.flatMap(childNodes(node, visitorKeys), (child) => {
    return inferredTypeParameterNames(child, visitorKeys);
  });

  return Match.value(node).pipe(
    Match.discriminator('type')('TSInferType', (inferType) => {
      return Array.prepend(descendantNames, inferType.typeParameter.name.name);
    }),
    Match.orElse(Function.constant(descendantNames)),
  );
};

/**
 * Type parameters a node declares itself, such as those of a generic function, class or alias.
 */
const declaredTypeParameterNames = (node: ESTree.Node): readonly string[] => {
  if (!Predicate.hasProperty(node, 'typeParameters') || Predicate.isNullish(node.typeParameters)) {
    return [];
  }

  return Array.map(node.typeParameters.params, (parameter) => {
    return parameter.name.name;
  });
};

/**
 * Type binders an ancestor puts in scope for the branch that leads to `descendant`.
 * A mapped type binds its key in its name and value types; a conditional type binds its `infer` names in the true branch.
 */
const namesBoundAt = (ancestor: ESTree.Node, descendant: ESTree.Node, visitorKeys: VisitorKeys): readonly string[] => {
  const declaredNames = declaredTypeParameterNames(ancestor);

  if (ancestor.type === 'TSMappedType' && (descendant === ancestor.nameType || descendant === ancestor.typeAnnotation)) {
    return Array.append(declaredNames, ancestor.key.name);
  }

  if (ancestor.type === 'TSConditionalType' && descendant === ancestor.trueType) {
    return Array.appendAll(declaredNames, inferredTypeParameterNames(ancestor.extendsType, visitorKeys));
  }

  return declaredNames;
};

/**
 * Type binders in scope at `descendant`, collected from `ancestor` outward up to the program.
 */
const namesBoundFrom = (ancestor: ESTree.Node | null, descendant: ESTree.Node, visitorKeys: VisitorKeys): readonly string[] => {
  if (Predicate.isNull(ancestor) || ancestor.type === 'Program') {
    return [];
  }

  return Array.appendAll(namesBoundAt(ancestor, descendant, visitorKeys), namesBoundFrom(ancestor.parent, ancestor, visitorKeys));
};

/**
 * Whether a type parameter in scope at a node, which shadows module-level aliases, has this name.
 */
export const bindsTypeParameter = (name: string, node: ESTree.Node, visitorKeys: VisitorKeys): boolean => {
  return Array.contains(namesBoundFrom(node, node, visitorKeys), name);
};
