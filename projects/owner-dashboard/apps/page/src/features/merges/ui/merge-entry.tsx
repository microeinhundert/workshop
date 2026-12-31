import { Detail, Folded } from '@microeinhundert/flow-map/parts';
import { isTicked } from '@microeinhundert/owner-dashboard-documents';
import { Array, type DateTime, Function, Match, Option } from 'effect';
import type { ReactElement, ReactNode } from 'react';

import { mergeTick } from '#src/features/merges/model/merge-tick.ts';
import { isReady, type Merge, mergeName } from '#src/features/merges/model/merge.ts';
import type { OnOwnerChange } from '#src/shared/model/owner-change.ts';
import { expectedWords } from '#src/shared/model/time-span.ts';
import { waitsWords } from '#src/shared/model/wording.ts';
import { ActionLink } from '#src/shared/ui/action-link.tsx';
import { Check } from '#src/shared/ui/check.tsx';
import { Entry } from '#src/shared/ui/entry.tsx';

import '#src/features/merges/ui/merge-entry.css';

/**
 * Props of {@link MergeEntry}.
 */
interface MergeEntryProps {
  readonly level: 2 | 3 | 4;
  /**
   * What stands before its name: a box to tick, or its place in the order.
   */
  readonly mark: ReactNode;
  readonly merge: Merge;
  readonly now: DateTime.Zoned;
}

/**
 * Props of {@link TickableMerge}.
 */
interface TickableMergeProps extends Omit<MergeEntryProps, 'mark'> {
  readonly onChange: OnOwnerChange;
}

/**
 * Props of {@link LaterMerge}.
 */
interface LaterMergeProps extends Omit<MergeEntryProps, 'level' | 'mark'> {
  readonly place: number;
}

/**
 * What nobody has tried yet, to be read before the merge.
 */
const Untested = ({ untested }: Pick<Merge, 'untested'>) => {
  const things = Match.value(untested.length).pipe(
    Match.when(1, Function.constant('1 thing')),
    Match.orElse((count) => {
      return `${count} things`;
    }),
  );

  return (
    <Folded label={`${things} not tested yet`}>
      <ul className="merge-untested">
        {Array.map(untested, (sentence) => {
          return <li key={sentence}>{sentence}</li>;
        })}
      </ul>
    </Folded>
  );
};

/**
 * What a merge waits for, why it comes, and what is not tested. Once it is ticked, that is done.
 */
const MergeDetails = ({ merge, now }: Pick<MergeEntryProps, 'merge' | 'now'>) => {
  const { expected, untested, waits, why } = merge;
  const ticked = isTicked(merge);

  return (
    <>
      {Option.isSome(waits) && <Detail>{waitsWords(waits.value)}</Detail>}
      {Option.isSome(expected) && !isReady(merge) && <Detail>{expectedWords(expected.value, now)}</Detail>}
      {ticked && <Detail>I check it, then it leaves the list.</Detail>}
      {!ticked && Option.isSome(why) && <Detail>{why.value}</Detail>}
      {!ticked && Array.isReadonlyArrayNonEmpty(untested) && <Untested untested={untested} />}
    </>
  );
};

/**
 * A merge with the link to its pull request, where it has one.
 */
const MergeEntry = ({ level, mark, merge, now }: MergeEntryProps) => {
  const { pullRequest } = merge;
  const name = mergeName(merge);

  return (
    <Entry
      action={
        Option.isSome(pullRequest) && (
          <ActionLink href={pullRequest.value.url} name={`Open ${pullRequest.value.number}, the pull request of: ${name}`}>
            <span className="merge-link-verb">Open</span> {pullRequest.value.number}
          </ActionLink>
        )
      }
      level={level}
      mark={mark}
      name={name}
      state={isTicked(merge) ? 'done' : 'open'}
    >
      <MergeDetails merge={merge} now={now} />
    </Entry>
  );
};

/**
 * A merge that can be made now, with the box to say that it is.
 */
export const TickableMerge = ({ level, merge, now, onChange }: TickableMergeProps): ReactElement => {
  const ticked = isTicked(merge);

  return (
    <MergeEntry
      level={level}
      mark={
        <Check
          isChecked={ticked}
          name={`${ticked ? 'Not merged after all' : 'I merged'}: ${mergeName(merge)}`}
          onPress={() => {
            onChange(mergeTick(merge));
          }}
        />
      }
      merge={merge}
      now={now}
    />
  );
};

/**
 * A merge that comes later, with its place in the order.
 */
export const LaterMerge = ({ merge, now, place }: LaterMergeProps): ReactElement => {
  return <MergeEntry level={4} mark={<span className="merge-place">{place}</span>} merge={merge} now={now} />;
};
