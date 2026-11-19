import { Array, Effect, Option } from 'effect';
import { AsyncResult, Atom, type Hydration } from 'effect/reactivity';
import { clientEntry, type Handle, on } from 'remix/component';

import type { DeletionTarget } from '@/features/generations/model/deletion-target';
import { groupProgressText, groupSummary, isGenerating, latestGroupState } from '@/features/generations/model/group-display';
import type { GroupStateSchema } from '@/features/generations/model/group-views';
import { DeleteDialog, useDeletionSelection } from '@/features/generations/ui/delete-dialog';
import { GroupItemView } from '@/features/generations/ui/group-item';
import { textOr } from '@/shared/lib/text';
import { callFailureMessage, groupProgressQuery, groupStatusQuery, type StreamFailure } from '@/shared/rpc/studio-client';
import type { GenerationAddressSchema } from '@/shared/rpc/studio-rpcs';
import { useAtom, useQuery, useState } from '@/shared/ui/component-atoms';
import { action, navigateTo } from '@/shared/ui/component-effects';
import { PageFooter } from '@/shared/ui/page-layout';
import { studioClientEntry, studioRoutes } from '@/shared/ui/routes';

/**
 * A generation group's state.
 */
type GroupState = typeof GroupStateSchema.Type;

/**
 * A group's live progress.
 */
type GroupProgress = AsyncResult.AsyncResult<GroupState, StreamFailure>;

/**
 * Props of the group page: the group it shows and the query results the server loaded for it.
 */
interface GroupProps {
  readonly address: typeof GenerationAddressSchema.Type;
  readonly hydration: readonly Hydration.DehydratedAtom[];
}

/**
 * What the group page's render steps need.
 */
interface GroupView {
  readonly busy: boolean;
  readonly failure: Option.Option<StreamFailure>;
  readonly group: GroupState;
  readonly open: (target: DeletionTarget) => void;
  readonly refresh: () => void;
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
const failureNotice = (failure: Option.Option<StreamFailure>) => {
  return Option.match(failure, {
    onNone: () => {
      return '';
    },
    onSome: callFailureMessage,
  });
};

/**
 * The page heading with the group summary and the button that deletes the whole group.
 */
const groupHeader = ({ group, open }: GroupView) => {
  return (
    <header class="page-heading">
      <div>
        <p class="eyebrow">ONE IDEA. MORE POSSIBILITIES.</p>
        <h1>
          Your generation group<span class="heading-dot">.</span>
        </h1>
        <p class="intro" id="group-summary">
          {groupSummary(group)}
        </p>
      </div>
      <button
        class="button button-secondary"
        id="delete-group"
        mix={on('click', () => {
          open(group);
        })}
        type="button"
      >
        Delete group
      </button>
    </header>
  );
};

/**
 * The status notice and manual refresh button; a failed update wins over the progress text.
 */
const groupToolbar = ({ busy, failure, group, refresh }: GroupView) => {
  return (
    <div class="group-toolbar">
      <p aria-live="polite" id="notice" role="status">
        {textOr(failureNotice(failure), groupProgressText(group))}
      </p>
      <button class="button button-secondary" disabled={busy} id="refresh" mix={on('click', refresh)} type="button">
        Refresh status
      </button>
    </div>
  );
};

/**
 * The grid of member cards.
 */
const groupItems = ({ busy, group, open }: GroupView) => {
  return (
    <div aria-busy={busy ? 'true' : 'false'} aria-label="Images in this generation group" id="group-items">
      {Array.map(group.items, (item) => {
        return <GroupItemView item={item} key={item.request_id} onDelete={open} />;
      })}
    </div>
  );
};

/**
 * The collapsible prompt every member of the group was generated from.
 */
const groupPrompt = (group: GroupState) => {
  return (
    <details class="group-prompt">
      <summary>Generation prompt</summary>
      <p>All images use this group's saved prompt, references and resolution.</p>
      <pre id="group-prompt">{textOr(group.prompt_details.text, 'No prompt available.')}</pre>
    </details>
  );
};

/**
 * The page content for a group whose state is known.
 */
const groupPage = (view: GroupView) => {
  return (
    <div class="page">
      <div class="page-topline">
        <a data-rmx-prefetch="intent" href={studioRoutes.pages.generations.href()}>
          ← Back to generations
        </a>
        <span class="private-label">Private generation group</span>
      </div>
      {groupHeader(view)}
      {groupToolbar(view)}
      {groupItems(view)}
      {groupPrompt(view.group)}
      <p class="save-note">Download saves the untouched full-resolution original. On iPhone or iPad, choose Save Image or Save to Files in the share sheet when available.</p>
      <PageFooter />
    </div>
  );
};

/**
 * Follows a group: its saved state from the server's seed, and its live progress while its members generate or
 * after the user asked for a refresh. Returns the reader of both and the refresh handler.
 */
const useGroupProgress = (handle: Handle<GroupProps>) => {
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

  const refresh = action(handle, () => {
    return Effect.all([Atom.set(requested.atom, true), Atom.refresh(statusQuery(handle.props)), Atom.refresh(groupProgressQuery(handle.props.address))], { concurrency: 1, discard: true });
  });

  return { progress, refresh, saved };
};

/**
 * The page for one generation group, following member progress automatically while generation runs. Deleting a
 * member refreshes the group in place; deleting the group returns to the gallery.
 */
const GroupPageView = (handle: Handle<GroupProps>) => {
  const { progress, refresh, saved } = useGroupProgress(handle);
  const selection = useDeletionSelection(handle);

  /**
   * Leaves the page once the whole group is deleted, or closes the dialog after a member was deleted.
   */
  const deleted = (target: DeletionTarget) => {
    if (target.kind !== 'bulk') {
      return selection.clear();
    }

    return navigateTo(studioRoutes.pages.generations.href());
  };

  return () => {
    const live = progress();

    const failure = Option.orElse(AsyncResult.error(live), () => {
      return AsyncResult.error(saved());
    });

    return (
      <main class="workspace" data-draft={handle.props.address.draft_id} data-request={handle.props.address.request_id} id="main">
        {Option.match(latestGroupState(saved(), live), {
          onNone: () => {
            return <p id="notice">{failureNotice(failure)}</p>;
          },
          onSome: (group) => {
            return groupPage({ busy: live.waiting, failure, group, open: selection.open, refresh });
          },
        })}
        <DeleteDialog onClose={selection.close} onDeleted={deleted} selected={selection.read()} />
      </main>
    );
  };
};

/**
 * The group page, hydrated in the browser from the Studio client bundle.
 */
export const Group = clientEntry(studioClientEntry('Group'), GroupPageView);
