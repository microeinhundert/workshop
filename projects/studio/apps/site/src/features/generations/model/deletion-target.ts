import { Function, Match, Option, Predicate, Schema, Struct } from 'effect';

import { GENERATION_REF_KEYS, type GenerationRef, GenerationRefSchema } from '#src/shared/model/identifiers.ts';

/**
 * The generation or group a deletion is confirmed for, by its generation reference; a group names its size.
 */
export const DeletionTargetSchema = Schema.TaggedUnion({
  Generation: GenerationRefSchema.fields,
  Group: {
    ...GenerationRefSchema.fields,
    count: Schema.Int,
  },
});

/**
 * The generation or group a deletion is confirmed for.
 */
export type DeletionTarget = typeof DeletionTargetSchema.Type;

/**
 * The page a deletion is confirmed on: the library, the page of one group, or the page of one result.
 */
export type DeletionPage = 'group' | 'library' | 'result';

/**
 * The deletion of one generation, addressed by its draft and request.
 */
export const generationDeletion = (generation: Omit<typeof DeletionTargetSchema.cases.Generation.Type, '_tag'>) => {
  return DeletionTargetSchema.cases.Generation.make(Struct.pick(generation, GENERATION_REF_KEYS));
};

/**
 * The deletion of a whole group, addressed by its draft and request and naming its size.
 */
export const groupDeletion = (group: Omit<typeof DeletionTargetSchema.cases.Group.Type, '_tag'>) => {
  return DeletionTargetSchema.cases.Group.make(Struct.pick(group, ['count', ...GENERATION_REF_KEYS]));
};

/**
 * The generation reference a deletion target addresses, which its RPC deletes.
 */
export const deletionRef = (target: DeletionTarget) => {
  return Struct.pick(target, GENERATION_REF_KEYS);
};

/**
 * The listing a page returns to once a deletion removed what it shows: the library, or the groups.
 */
export type DeletionExit = 'groups' | 'library';

/**
 * What a deletion answered that decides where its page goes: the group it emptied, and so deleted along with its
 * last image, if any.
 */
export interface DeletionOutcome {
  readonly emptiedGroup?: GenerationRef;
}

/**
 * Where a page goes once a deletion is done: a result page returns to the library, and a group page to the groups
 * once its group is gone, deleted itself or along with its last image; a page whose content remains stays, as none.
 */
export const deletionExit = (target: DeletionTarget, page: DeletionPage, outcome: DeletionOutcome): Option.Option<DeletionExit> => {
  const isGroupGone = DeletionTargetSchema.guards.Group(target) || Predicate.isNotUndefined(outcome.emptiedGroup);

  return Match.value(page).pipe(
    Match.when('result', () => {
      return Option.some<DeletionExit>('library');
    }),
    Match.when('group', () => {
      return Option.liftPredicate<DeletionExit>('groups', Function.constant(isGroupGone));
    }),
    Match.when('library', () => {
      return Option.none<DeletionExit>();
    }),
    Match.exhaustive,
  );
};
