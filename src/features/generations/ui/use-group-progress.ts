import { Effect, Option } from 'effect';
import { AsyncResult, Atom, type Hydration } from 'effect/reactivity';
import type { Handle } from 'remix/component';

import { isGenerating } from '@/features/generations/model/group-display';
import type { GroupStateSchema } from '@/features/generations/model/group-views';
import { callFailureMessage, groupProgressQuery, groupStatusQuery, type StreamFailure } from '@/shared/rpc/studio-client';
import type { GenerationAddressSchema } from '@/shared/rpc/studio-rpcs';
import { useAtom, useQuery, useState } from '@/shared/ui/component-atoms';

/**
 * A generation group's state.
 */
type GroupState = typeof GroupStateSchema.Type;

/**
 * A group's live progress.
 */
type GroupProgress = AsyncResult.AsyncResult<GroupState, StreamFailure>;

/**
 * Props of a page that follows a group: the group and the query results the server loaded for it.
 */
export interface GroupProps {
  readonly address: typeof GenerationAddressSchema.Type;
  readonly hydration: readonly Hydration.DehydratedAtom[];
}

/**
 * The progress of a group that is not being followed.
 */
const NOT_FOLLOWED: Atom.Atom<GroupProgress> = Atom.make(AsyncResult.initial<GroupState, StreamFailure>());

/**
 * The saved-state query of the group the props name.
 */
const statusQuery = (props: GroupProps) => {
  return groupStatusQuery(props.address);
};

/**
 * The query results the server loaded for the page.
 */
const seededResults = (props: GroupProps) => {
  return props.hydration;
};

/**
 * The progress the page follows: the live progress of the group once it is followed, nothing before.
 */
const followedProgress = (props: GroupProps, followed: boolean): Atom.Atom<GroupProgress> => {
  if (!followed) {
    return NOT_FOLLOWED;
  }

  return groupProgressQuery(props.address);
};

/**
 * The message of a failed update, or nothing.
 */
export const failureNotice = (failure: Option.Option<StreamFailure>) => {
  return Option.match(failure, {
    onNone: () => {
      return '';
    },
    onSome: callFailureMessage,
  });
};

/**
 * Follows a group: its saved state from the server's seed, and its live progress while its members generate or
 * after the user asked for a refresh. Returns the readers of both and the program that refreshes them.
 */
export const useGroupProgress = (handle: Handle<GroupProps>) => {
  const saved = useQuery(handle, statusQuery, seededResults);
  const requested = useState(handle, false);

  const progress = useAtom(handle, {
    atom: (props) => {
      return followedProgress(props, requested.read() || Option.exists(AsyncResult.value(saved()), isGenerating));
    },
    initial: () => {
      return AsyncResult.initial<GroupState, StreamFailure>();
    },
  });

  const refresh = Effect.suspend(() => {
    return Effect.all([Atom.set(requested.atom, true), Atom.refresh(statusQuery(handle.props)), Atom.refresh(groupProgressQuery(handle.props.address))], { concurrency: 1, discard: true });
  });

  return { progress, refresh, saved };
};
