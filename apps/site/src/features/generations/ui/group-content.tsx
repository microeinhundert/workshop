import type { ComponentProgram } from '@studio/ui/binding/component-programs.ts';
import type { Handle } from 'remix/component';

import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { GroupHeader } from '#src/features/generations/ui/group-header.tsx';
import { GroupItems } from '#src/features/generations/ui/group-items.tsx';
import { GroupPrompt } from '#src/features/generations/ui/group-prompt.tsx';
import { GroupToolbar } from '#src/features/generations/ui/group-toolbar.tsx';

import styles from '#src/features/generations/ui/group-content.module.css';

/**
 * Props of {@link GroupContent}: the group, whether an update is running, and the program that refreshes the group.
 */
interface GroupContentProps {
  readonly busy: boolean;
  readonly group: typeof GroupStateSchema.Type;
  readonly onRefresh: ComponentProgram;
}

/**
 * The page content for a group whose state is known: heading, status, members, prompt and saving note.
 */
export const GroupContent = (handle: Handle<GroupContentProps>) => {
  return () => {
    const { busy, group, onRefresh } = handle.props;

    return (
      <>
        <GroupHeader group={group} />
        <GroupToolbar busy={busy} group={group} onRefresh={onRefresh} />
        <GroupItems busy={busy} items={group.items} />
        <GroupPrompt group={group} />
        <p class={styles.saveNote}>Download saves the untouched full-resolution original. On iPhone or iPad, choose Save Image or Save to Files in the share sheet when available.</p>
      </>
    );
  };
};
