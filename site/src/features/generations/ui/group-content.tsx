import type { Option } from 'effect';
import type { Handle } from 'remix/component';

import type { DeletionTarget } from '@/features/generations/model/deletion-target';
import type { GroupStateSchema } from '@/features/generations/model/group-views';
import { GroupHeader } from '@/features/generations/ui/group-header';
import { GroupItems } from '@/features/generations/ui/group-items';
import { GroupPrompt } from '@/features/generations/ui/group-prompt';
import { GroupToolbar } from '@/features/generations/ui/group-toolbar';
import { studioRoutes } from '@/shared/routes/studio-routes';
import type { StreamFailure } from '@/shared/rpc/studio-client';
import type { ComponentProgram } from '@/shared/ui/component-programs';
import { Page } from '@/shared/ui/page';
import { PageFooter } from '@/shared/ui/page-footer';
import { PageTopline } from '@/shared/ui/page-topline';
import { PrivateLabel } from '@/shared/ui/private-label';

import styles from '@/features/generations/ui/group-content.module.css';

/**
 * Props of {@link GroupContent}: the group, whether an update is running, why the last one failed, and the
 * programs that ask to delete a target and refresh the group.
 */
interface GroupContentProps {
  readonly busy: boolean;
  readonly failure: Option.Option<StreamFailure>;
  readonly group: typeof GroupStateSchema.Type;
  readonly onDelete: (target: DeletionTarget) => ComponentProgram;
  readonly onRefresh: ComponentProgram;
}

/**
 * The page content for a group whose state is known: heading, status, members, prompt and saving note.
 */
export const GroupContent = (handle: Handle<GroupContentProps>) => {
  return () => {
    const { busy, failure, group, onDelete, onRefresh } = handle.props;

    return (
      <Page width="library">
        <PageTopline>
          <a data-rmx-prefetch="intent" href={studioRoutes.pages.generations.href()}>
            ← Back to generations
          </a>
          <PrivateLabel>Private generation group</PrivateLabel>
        </PageTopline>
        <GroupHeader group={group} onDelete={onDelete} />
        <GroupToolbar busy={busy} failure={failure} group={group} onRefresh={onRefresh} />
        <GroupItems busy={busy} items={group.items} onDelete={onDelete} />
        <GroupPrompt group={group} />
        <p class={styles.saveNote}>Download saves the untouched full-resolution original. On iPhone or iPad, choose Save Image or Save to Files in the share sheet when available.</p>
        <PageFooter />
      </Page>
    );
  };
};
