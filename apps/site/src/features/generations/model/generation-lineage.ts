import { Array, Option, Schema } from 'effect';

import type { Generation } from '#src/features/generations/model/generation.ts';
import { type GenerationRef, GenerationRefSchema, type Identifier } from '#src/shared/model/identifiers.ts';

/**
 * How a generation relates to another one: the generation its draft was edited from, the generation it repeats, or the
 * group it belongs to.
 */
export const LineageRelationSchema = Schema.Literals(['parent', 'repeatOf', 'group']);

/**
 * How a generation relates to another one.
 */
export type LineageRelation = typeof LineageRelationSchema.Type;

/**
 * One relation of a generation and the generation or group it points to.
 */
export interface Lineage {
  readonly ref: GenerationRef;
  readonly relation: LineageRelation;
}

/**
 * A relation to a request of the generation's own draft, when the generation names one.
 */
const sameDraft = (generation: Generation, relation: LineageRelation, requestId: Identifier | undefined) => {
  return Option.map(Option.fromUndefinedOr(requestId), (id): Lineage => {
    return {
      ref: GenerationRefSchema.make({
        draftId: generation.draftId,
        requestId: id,
      }),
      relation,
    };
  });
};

/**
 * Where a generation comes from and where it belongs, in this order: the generation its draft was edited from, the
 * generation it repeats and its group, each only when it has one.
 */
export const generationLineage = (generation: Generation): readonly Lineage[] => {
  const parent = Option.map(
    Option.flatMap(Option.fromUndefinedOr(generation.input), (input) => {
      return input.parent;
    }),
    (ref): Lineage => {
      return {
        ref,
        relation: 'parent',
      };
    },
  );

  return Array.getSomes([parent, sameDraft(generation, 'repeatOf', generation.repeatOf), sameDraft(generation, 'group', generation.groupId)]);
};
