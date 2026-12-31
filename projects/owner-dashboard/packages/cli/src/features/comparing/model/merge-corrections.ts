import { DocumentIdSchema, isMerged, isTicked, MergeFieldsSchema, pullRequestLink } from '@microeinhundert/owner-dashboard-documents';
import { Array, Function, HashMap, Match, Option, Schema } from 'effect';

import { type Correction, toLookAt } from '#src/features/comparing/model/correction.ts';
import { type GithubRecord, type GithubRecords, type GithubState, isMergedPullRequest, type PullRequestRecord } from '#src/features/comparing/model/github-record.ts';
import { type SavedDashboard, type SavedDocument, targetOf } from '#src/features/comparing/model/saved-documents.ts';
import type { DatabaseWrite } from '#src/shared/model/database-call.ts';
import { documentPath } from '#src/shared/model/document-path.ts';

/**
 * Reads a merge as the page does.
 */
const readMerge = Schema.decodeOption(MergeFieldsSchema);

/**
 * A stored merge with the pull request it names.
 */
interface NamedMerge {
  readonly isMerged: boolean;
  readonly isTicked: boolean;
  readonly number: number;
  readonly saved: SavedDocument;
  readonly title: string;
}

/**
 * What else the page holds.
 */
interface Surroundings {
  /**
   * Whether a merge stays that is not merged.
   */
  readonly isOtherLeft: boolean;
  /**
   * The merges that leave an entry in the log; one that is marked and has to stay leaves none.
   */
  readonly leaving: readonly NamedMerge[];
  readonly log: readonly SavedDocument[];
}

/**
 * A stored merge with the pull request it names; none where that cannot be read.
 */
const namedMerge = (saved: SavedDocument): Option.Option<NamedMerge> => {
  return Option.gen(function* () {
    const merge = yield* readMerge(saved.data);
    const { label, number } = yield* merge.pullRequest;

    return {
      isMerged: isMerged(merge),
      isTicked: isTicked(merge),
      number,
      saved,
      title: Option.getOrElse(merge.title, Function.constant(label)),
    };
  });
};

/**
 * The merges whose pull request can be read.
 */
const namedMerges = (merges: readonly SavedDocument[]): readonly NamedMerge[] => {
  return Array.getSomes(Array.map(merges, namedMerge));
};

/**
 * The entry of the log that a merge leaves; none where it is there, or another merge with the same number
 * leaves it. Its ID comes from that number, so that two sessions never write it twice.
 */
const logEntry = ({ number, saved, title }: NamedMerge, mergedAt: string, { leaving, log }: Pick<Surroundings, 'leaving' | 'log'>): Option.Option<DatabaseWrite> => {
  const id = DocumentIdSchema.make(`merged-${number}`);

  const isLogged = Array.some(log, (entry) => {
    return entry.id === id;
  });

  const isLeftByAnother = Array.findFirst(leaving, (merge) => {
    return merge.number === number;
  }).pipe(
    Option.exists((first) => {
      return first.saved.id !== saved.id;
    }),
  );

  if (isLogged || isLeftByAnother) {
    return Option.none();
  }

  return Option.some({
    data: {
      at: mergedAt,
      links: [pullRequestLink(number)],
      text: `Merged: ${title}.`,
    },
    op: 'set',
    path: documentPath('log', id),
  });
};

/**
 * Takes a merge from the page. Where no other stays it is marked and not deleted, since the page takes a list with
 * nothing in it for lost. As every session does so, two that write at the same time never leave the list bare either.
 */
const removal = ({ saved }: NamedMerge, isOtherLeft: boolean): DatabaseWrite => {
  const target = targetOf('merges', saved);

  if (isOtherLeft) {
    return {
      ...target,
      op: 'delete',
    };
  }

  return {
    ...target,
    data: {
      state: 'merged',
    },
    op: 'update',
  };
};

/**
 * Takes a merge that is done from the page, and says so in the log; none where it is marked and has to stay.
 */
const merged = (merge: NamedMerge, mergedAt: Option.Option<string>, { isOtherLeft, ...page }: Surroundings): Option.Option<Correction> => {
  if (merge.isMerged && !isOtherLeft) {
    return Option.none();
  }

  const entry = Option.flatMap(mergedAt, (at) => {
    return logEntry(merge, at, page);
  });

  return Option.some({
    found: `Pull request ${merge.number} is merged, and the page still has it.`,
    writes: [removal(merge, isOtherLeft), ...Option.toArray(entry)],
  });
};

/**
 * What is wrong with a merge that is still open; the tick of the owner says that it is not.
 */
const openMerge = (merge: NamedMerge): Option.Option<Correction> => {
  if (!merge.isTicked) {
    return Option.none();
  }

  return Option.some(toLookAt(`The owner ticked pull request ${merge.number}, but it is still open. Tell them.`));
};

/**
 * What is wrong with a merge whose pull request was closed.
 */
const closedMerge = ({ number }: NamedMerge) => {
  return Option.some(toLookAt(`Pull request ${number} was closed without a merge. Take it from the page, or name the one that replaces it.`));
};

/**
 * What is wrong with a merge by its pull request; none where the page is right.
 */
const pullRequestCorrection = (merge: NamedMerge, record: PullRequestRecord, surroundings: Surroundings): Option.Option<Correction> => {
  return Match.value(record.state).pipe(
    Match.when('CLOSED', () => {
      return closedMerge(merge);
    }),
    Match.when('MERGED', () => {
      return merged(merge, record.mergedAt, surroundings);
    }),
    Match.when('OPEN', () => {
      return openMerge(merge);
    }),
    Match.exhaustive,
  );
};

/**
 * What is wrong with a merge by the record of its number; none where the page is right.
 */
const correctionOf = (merge: NamedMerge, record: GithubRecord, surroundings: Surroundings) => {
  return Match.value(record).pipe(
    Match.discriminatorsExhaustive('__typename')({
      Issue: () => {
        return Option.some(toLookAt(`${merge.number} is an issue, and the page names it as a pull request.`));
      },
      PullRequest: (pullRequest) => {
        return pullRequestCorrection(merge, pullRequest, surroundings);
      },
    }),
  );
};

/**
 * The merges that cannot be compared, since their pull request cannot be read.
 */
const unreadable = (merges: readonly SavedDocument[]): readonly Correction[] => {
  const nameless = Array.filter(merges, (merge) => {
    return Option.isNone(namedMerge(merge));
  });

  return Array.map(nameless, ({ id }) => {
    return toLookAt(`${documentPath('merges', id)} names no pull request that can be read. Store its number as pullRequest.`);
  });
};

/**
 * The pull requests that are open and that no merge of the page names.
 */
const unnamed = (named: readonly NamedMerge[], open: GithubState['open']): readonly Correction[] => {
  const numbers = Array.map(named, ({ number }) => {
    return number;
  });

  const missing = Array.filter(open, ({ isDraft, number }) => {
    return !isDraft && !Array.contains(numbers, number);
  });

  return Array.map(missing, ({ number, title }) => {
    return toLookAt(`Pull request ${number} ("${title}") is open, and the page does not name it. Add it where only the owner merges it.`);
  });
};

/**
 * Whether GitHub says that a merge is done.
 */
const isDone = ({ number }: NamedMerge, records: GithubRecords) => {
  return Option.exists(HashMap.get(records, number), isMergedPullRequest);
};

/**
 * What the merges of the page say otherwise than GitHub, and what they do not say.
 */
export const mergeCorrections = ({ log, merges }: SavedDashboard, { open, records }: GithubState): readonly Correction[] => {
  const named = namedMerges(merges);

  const done = Array.filter(named, (merge) => {
    return isDone(merge, records);
  });

  const isOtherLeft = done.length < merges.length;

  const surroundings = {
    isOtherLeft,
    leaving: Array.filter(named, (merge) => {
      return isOtherLeft || !merge.isMerged;
    }),
    log,
  };

  const wrong = Array.map(named, (merge) => {
    return Option.match(HashMap.get(records, merge.number), {
      onNone: () => {
        return Option.some(toLookAt(`There is no pull request ${merge.number}, which the page names.`));
      },
      onSome: (record) => {
        return correctionOf(merge, record, surroundings);
      },
    });
  });

  return [...Array.getSomes(wrong), ...unreadable(merges), ...unnamed(named, open)];
};

/**
 * The numbers GitHub is asked about for the merges.
 */
export const mergeNumbers = (merges: readonly SavedDocument[]): readonly number[] => {
  return Array.map(namedMerges(merges), ({ number }) => {
    return number;
  });
};
