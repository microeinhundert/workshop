import type { MergeFieldsSchema } from '@microeinhundert/owner-dashboard-documents';
import { Function, Option } from 'effect';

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
 * What a merge is called.
 */
export const mergeName = ({ title }: Merge): string => {
  return Option.getOrElse(title, Function.constant('A pull request without a title'));
};
