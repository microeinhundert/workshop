import type { ComponentHandle } from '@studio/ui/binding/component-atoms.ts';
import { type TrackedMutation, useTrackedMutation } from '@studio/ui/binding/tracked-mutation.ts';

import { causeFailureMessage, type StreamFailure } from '#src/shared/model/call-failure.ts';

/**
 * A component's tracked Studio RPC mutation.
 */
export type StudioMutation = TrackedMutation<StreamFailure>;

/**
 * Gives a component one tracked Studio RPC mutation, which shows a failure with its Studio message, a failed request
 * as a connection hint, and a defect or interruption as an unexpected problem.
 */
export const useStudioMutation = <Props>(handle: ComponentHandle<Props>): StudioMutation => {
  return useTrackedMutation(handle, causeFailureMessage);
};
