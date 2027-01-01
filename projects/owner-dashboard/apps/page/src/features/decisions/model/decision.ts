import type { DecisionFieldsSchema } from '@microeinhundert/owner-dashboard-documents';
import { Function, Option } from 'effect';

import type { ReadDocument } from '#src/shared/model/document-store.ts';

/**
 * What was decided for the owner while they were away.
 */
export type Decision = ReadDocument<typeof DecisionFieldsSchema.Type>;

/**
 * What a decision is called.
 */
export const decisionName = ({ text }: Decision): string => {
  return Option.getOrElse(text, Function.constant('A decision without a text'));
};
