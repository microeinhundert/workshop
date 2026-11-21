import { Array } from 'effect';
import type { Handle } from 'remix/component';

import type { GroupItemSchema } from '#src/features/generations/model/group-views.ts';
import { GroupItem } from '#src/features/generations/ui/group-item/group-item.tsx';

import styles from '#src/features/generations/ui/group-items/group-items.module.css';

/**
 * Props of {@link GroupItems}: the members and whether an update is running.
 */
interface GroupItemsProps {
  readonly busy: boolean;
  readonly items: readonly (typeof GroupItemSchema.Type)[];
}

/**
 * The grid of member cards.
 */
export const GroupItems = (handle: Handle<GroupItemsProps>) => {
  return () => {
    return (
      <div aria-busy={handle.props.busy ? 'true' : 'false'} aria-label="Images in this generation group" class={styles.items} id="group-items">
        {Array.map(handle.props.items, (item) => {
          return <GroupItem item={item} key={item.requestId} />;
        })}
      </div>
    );
  };
};
