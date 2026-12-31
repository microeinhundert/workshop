import { Detail } from '@microeinhundert/flow-map/parts';
import type { DocumentId } from '@microeinhundert/owner-dashboard-documents';
import { Array, type DateTime, Function, Option } from 'effect';
import type { ReactElement } from 'react';

import { mergeGroups } from '#src/features/merges/model/merge-groups.ts';
import { type Merge, mergeName } from '#src/features/merges/model/merge.ts';
import { LaterMerge, TickableMerge } from '#src/features/merges/ui/merge-entry.tsx';
import { type Collection, documentsOf } from '#src/shared/model/collection.ts';
import type { OnOwnerChange } from '#src/shared/model/owner-change.ts';
import { EmptyNotice } from '#src/shared/ui/empty-notice.tsx';
import { EntryList, TitledEntryList } from '#src/shared/ui/entry-list.tsx';
import { Section } from '#src/shared/ui/section.tsx';

/**
 * Props of {@link MergeSection}: what only the owner merges, and the time where the reader is.
 */
interface MergeSectionProps {
  /**
   * The merge that stands at the top of the page, and so not here.
   */
  readonly elsewhere: Option.Option<DocumentId>;
  readonly merges: Collection<Merge>;
  readonly now: DateTime.Zoned;
  readonly onChange: OnOwnerChange;
}

/**
 * What the list of the ready merges says when it is empty.
 */
const nothingReady = (later: readonly Merge[]) => {
  return Option.match(Array.head(later), {
    onNone: Function.constant('I notify you when the next one is ready.'),
    onSome: (next) => {
      return `Next comes ${mergeName(next)}. I notify you when it is ready.`;
    },
  });
};

/**
 * What can be merged now, or word of what comes next.
 */
const ReadyMerges = ({ elsewhere, merges, now, onChange }: MergeSectionProps) => {
  const { later, ready } = mergeGroups(documentsOf(merges));

  if (Array.isReadonlyArrayEmpty(ready)) {
    return <EmptyNotice collection={merges} text={nothingReady(later)} title="All merged" />;
  }

  const others = Array.filter(ready, ({ id }) => {
    return !Option.contains(elsewhere, id);
  });

  if (Array.isReadonlyArrayEmpty(others)) {
    return <Detail>The next one stands at the top of the page.</Detail>;
  }

  return (
    <EntryList
      entries={Array.map(others, (merge) => {
        return <TickableMerge key={merge.id} level={3} merge={merge} now={now} onChange={onChange} />;
      })}
      isOrdered
    />
  );
};

/**
 * What only the owner merges: what is ready, what comes later, and the releases.
 */
export const MergeSection = ({ elsewhere, merges, now, onChange }: MergeSectionProps): ReactElement => {
  const { later, releases } = mergeGroups(documentsOf(merges));

  return (
    <Section anchor="merges" lead={Option.none()} title="Merge">
      <ReadyMerges elsewhere={elsewhere} merges={merges} now={now} onChange={onChange} />
      <TitledEntryList
        entries={Array.map(later, (merge, index) => {
          return <LaterMerge key={merge.id} merge={merge} now={now} place={index + 1} />;
        })}
        isOrdered
        title="Later, in this order"
      />
      <TitledEntryList
        entries={Array.map(releases, (merge) => {
          return <TickableMerge key={merge.id} level={4} merge={merge} now={now} onChange={onChange} />;
        })}
        isOrdered={false}
        title="Releases, in any order. Merging one publishes it."
      />
    </Section>
  );
};
