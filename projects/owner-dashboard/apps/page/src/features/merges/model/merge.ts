import type { MergeFieldsSchema } from '@microeinhundert/owner-dashboard-documents';
import { Boolean, Function, Option } from 'effect';

import type { ReadDocument } from '#src/shared/model/document-store.ts';

/**
 * A pull request that only the owner merges.
 */
export type Merge = ReadDocument<typeof MergeFieldsSchema.Type>;

/**
 * Whether it publishes a new version.
 */
export const isRelease = ({ kind }: Merge): boolean => {
  return Option.contains(kind, 'release');
};

/**
 * Whether the owner can merge it now.
 */
export const isReady = ({ state }: Merge): boolean => {
  return Option.contains(state, 'ready');
};

/**
 * Whether the owner says that they merged it. A session checks that and takes it from the list.
 */
export const isTicked = ({ ticked }: Merge): boolean => {
  return Option.getOrElse(ticked, Function.constFalse);
};

/**
 * Whether GitHub says that it is merged. Only a list that would be bare without it still holds it.
 */
export const isMerged = ({ state }: Merge): boolean => {
  return Option.contains(state, 'merged');
};

/**
 * Whether the owner has nothing to do with it any more.
 */
export const isOver = (merge: Merge): boolean => {
  return isTicked(merge) || isMerged(merge);
};

/**
 * What a merge is called.
 */
export const mergeName = ({ title }: Merge): string => {
  return Option.getOrElse(title, Function.constant('A pull request without a title'));
};

/**
 * Whether it waits for the owner now. A release can always wait.
 */
export const isMergeDue = (merge: Merge): boolean => {
  return Boolean.every([isReady(merge), !isRelease(merge), !isTicked(merge)]);
};
