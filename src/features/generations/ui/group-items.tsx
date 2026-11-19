import { Array } from 'effect';
import type { Handle } from 'remix/component';

import type { DeletionTarget } from '@/features/generations/model/deletion-target';
import type { GroupItemSchema } from '@/features/generations/model/group-views';
import { GroupItem } from '@/features/generations/ui/group-item';
import type { ComponentProgram } from '@/shared/ui/component-programs';

import styles from '@/features/generations/ui/group-items.module.css';

/**
 * Props of {@link GroupItems}: the members, whether an update is running, and the program that asks to delete one.
 */
interface GroupItemsProps {
  readonly busy: boolean;
  readonly items: readonly (typeof GroupItemSchema.Type)[];
  readonly onDelete: (target: DeletionTarget) => ComponentProgram;
}

/**
 * The grid of member cards.
 */
export const GroupItems = (handle: Handle<GroupItemsProps>) => {
  return () => {
    return (
      <div aria-busy={handle.props.busy ? 'true' : 'false'} aria-label="Images in this generation group" class={styles.items} id="group-items">
        {Array.map(handle.props.items, (item) => {
          return <GroupItem item={item} key={item.request_id} onDelete={handle.props.onDelete} />;
        })}
      </div>
    );
  };
};
