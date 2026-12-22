import { Array, DateTime, Function, Option, pipe, Record, Result, String } from 'effect';

import type { PullRequest, ReviewThread } from '#src/features/forge/model/forge-records.ts';
import { AUTHOR_TOKEN, type PrCurrentOptions } from '#src/features/pull-request/model/pull-request-options.ts';
import { checkedRegExp, type RegExpText } from '#src/shared/model/regexp-text.ts';

/**
 * A touched branch with its open pull request and what git says of it: the branch's tip, whether it is checked out in
 * its working copy, and how many of its commits the pull request's head lacks, or why git gives no count of them.
 */
export interface BranchRequest {
  readonly ahead: Result.Result<number, string>;
  readonly branch: string;
  readonly checkedOut: boolean;
  readonly pullRequest: PullRequest;
  readonly root: string;
  readonly tip: string;
}

/**
 * A review thread a pull request owes an answer: `unanswered`, or `unresolved` when it was answered fixed but is not
 * resolved; with the place it is on and its URL.
 */
interface OwedThread {
  readonly kind: 'unanswered' | 'unresolved';
  readonly place: string;
  readonly url: Option.Option<string>;
}

/**
 * What a pull request owes its branch: the commits to push, or why git gives no count of them, a stale body, threads
 * and a ready mark.
 */
interface OwedCurrency {
  readonly ahead: Result.Result<number, string>;
  readonly request: BranchRequest;
  readonly staleBody: boolean;
  readonly threads: readonly OwedThread[];
  readonly unready: boolean;
}

/**
 * The shortest head a finish verdict may name.
 */
const MIN_HEAD = 7;

/**
 * The first code point that is no control character, and the one control character above it (DEL).
 */
const PRINTABLE_FROM = 0x20;

/**
 * DEL, a control character above the printable range's start.
 */
const DELETE = 0x7f;

/**
 * Whether a character prints: a path from the forge may carry control characters into the agent's context.
 */
const prints = (character: string) => {
  return pipe(
    character,
    String.codePointAt(0),
    Option.exists((code) => {
      return code >= PRINTABLE_FROM && code !== DELETE;
    }),
  );
};

/**
 * A path without its control characters.
 */
const printablePath = (path: string) => {
  return pipe(path, String.split(''), Array.filter(prints), Array.join(''));
};

/**
 * The answer a thread's newest marked comment gives (`open`, `fixed`), if any comment carries the marker.
 */
const threadAnswer = (thread: ReviewThread, marker: RegExp) => {
  return pipe(
    Array.findLast(thread.comments, (comment) => {
      return marker.test(comment.body);
    }),
    Option.flatMapNullishOr((comment) => {
      return marker.exec(comment.body)?.[1];
    }),
  );
};

/**
 * The start of the pull request's forge URLs, such as `https://github.com/`.
 */
const forgeOrigin = (pullRequest: PullRequest) => {
  return pipe(
    pullRequest.url,
    String.match(/^https:\/\/[^/]+\//u),
    Option.map((match) => {
      return match[0];
    }),
  );
};

/**
 * A thread's URL when it lies on the pull request's own forge; any other is dropped, so a comment cannot plant a link.
 */
const safeUrl = (url: string, pullRequest: PullRequest) => {
  const onForge = Option.exists(forgeOrigin(pullRequest), (start) => {
    return pipe(url, String.startsWith(start));
  });

  return Option.liftPredicate(url, () => {
    return onForge && !/\s/u.test(url);
  });
};

/**
 * Where a thread is: its path, and its line when it is on one.
 */
const threadPlace = (thread: ReviewThread) => {
  const line = Option.match(thread.line, {
    onNone: Function.constant(''),
    onSome: (number) => {
      return `:${number}`;
    },
  });

  return String.concat(printablePath(thread.path), line);
};

/**
 * The answer a thread owes, if it owes one: unresolved and not answered `open`.
 */
const owedThread = (pullRequest: PullRequest, marker: RegExp) => {
  return (thread: ReviewThread): Option.Option<OwedThread> => {
    const answer = threadAnswer(thread, marker);

    if (thread.resolved || Option.contains(answer, 'open')) {
      return Option.none();
    }

    return Option.some({
      kind: Option.isSome(answer) ? 'unresolved' : 'unanswered',
      place: threadPlace(thread),
      url: Option.flatMap(Array.last(thread.comments), (comment) => {
        return safeUrl(comment.url, pullRequest);
      }),
    });
  };
};

/**
 * The threads a pull request owes an answer.
 */
const owedThreads = (pullRequest: PullRequest, options: PrCurrentOptions): readonly OwedThread[] => {
  return Array.getSomes(Array.map(pullRequest.threads, owedThread(pullRequest, checkedRegExp(options.threadMarker))));
};

/**
 * Whether the body was last edited (or, never edited, written) before the head commit was made.
 */
const isStale = (pullRequest: PullRequest) => {
  const written = Option.getOrElse(pullRequest.editedAt, Function.constant(pullRequest.createdAt));

  return Option.exists(pullRequest.headCommittedAt, (committed) => {
    return Option.exists(Option.all([DateTime.make(written), DateTime.make(committed)]), ([edited, made]) => {
      return DateTime.isLessThan(edited, made);
    });
  });
};

/**
 * The line after the finish marker in a finish comment, if the marker has one after it.
 */
const verdictLine = (body: string, marker: string) => {
  const lines = Array.map(String.split(body, '\n'), String.trim);

  return pipe(
    Array.findFirstIndex(lines, String.includes(marker)),
    Option.flatMap((at) => {
      return Array.get(lines, at + 1);
    }),
  );
};

/**
 * Whether a head a finish comment names is at least 7 characters and the start of the pull request's head.
 */
const namesHead = (named: string, headSha: string) => {
  return named.length >= MIN_HEAD && pipe(headSha, String.startsWith(named));
};

/**
 * Whether a verdict line says ready at the given head: the ready word, then a head of at least 7 characters the
 * pull request's head starts with.
 */
const readyAt = (line: string, headSha: string, options: PrCurrentOptions) => {
  const words = String.split(line, ' ');

  const head = Option.filter(Array.get(words, 1), (named) => {
    return namesHead(named, headSha);
  });

  return Option.contains(Array.get(words, 0), options.readyVerdict) && Option.isSome(head);
};

/**
 * Whether the finish comment's body matches the finish pattern with a `sha` group that names the head.
 */
const matchesPattern = (body: string, pattern: RegExpText, headSha: string) => {
  return pipe(
    body,
    String.match(checkedRegExp(pattern)),
    Option.flatMapNullishOr((match) => {
      return match.groups;
    }),
    Option.flatMap(Record.get('sha')),
    Option.exists((named) => {
      return namesHead(named, headSha);
    }),
  );
};

/**
 * Whether a finish comment says the pull request is ready at its current head: by the finish pattern when one is
 * configured, else on the line after the marker.
 */
const saysReady = (body: string, headSha: string, options: PrCurrentOptions) => {
  return Option.match(Option.fromUndefinedOr(options.finishPattern), {
    onNone: () => {
      return Option.exists(verdictLine(body, options.finishMarker), (line) => {
        return readyAt(line, headSha, options);
      });
    },
    onSome: (pattern) => {
      return matchesPattern(body, pattern, headSha);
    },
  });
};

/**
 * Whether a login may finish the pull request: it is one of `finishAuthors`, or the pull request's author and the list
 * has the token `author`.
 */
const mayFinish = (login: string, pullRequest: PullRequest, options: PrCurrentOptions) => {
  return Array.some(options.finishAuthors, (allowed) => {
    if (allowed === AUTHOR_TOKEN) {
      return login === pullRequest.author;
    }

    return allowed === login;
  });
};

/**
 * Whether a draft's finish comment, written by one of `finishAuthors` (by default its author), says it is ready at its
 * current head.
 */
const isFinished = (pullRequest: PullRequest, options: PrCurrentOptions) => {
  const finish = Option.filter(pullRequest.finish, (comment) => {
    return mayFinish(comment.author, pullRequest, options);
  });

  const ready = Option.exists(finish, (comment) => {
    return saysReady(comment.body, pullRequest.headSha, options);
  });

  return pullRequest.draft && ready;
};

/**
 * Whether the pull request lacks no commit of its branch, as far as git counted them.
 */
const carriesAll = ({ ahead }: OwedCurrency) => {
  return Option.contains(Result.getSuccess(ahead), 0);
};

/**
 * Whether the pull request owes its branch anything.
 */
const owesAnything = (owed: OwedCurrency) => {
  return Array.some([!carriesAll(owed), owed.staleBody, Array.isReadonlyArrayNonEmpty(owed.threads), owed.unready], Function.identity);
};

/**
 * What an open pull request owes its branch under the configured checks; none when it is current.
 */
export const owedCurrency = (request: BranchRequest, options: PrCurrentOptions): Option.Option<OwedCurrency> => {
  const { checks } = options;
  const { pullRequest } = request;

  const owed: OwedCurrency = {
    ahead: Array.contains(checks, 'ahead') ? request.ahead : Result.succeed(0),
    request,
    staleBody: Array.contains(checks, 'stale_body') && isStale(pullRequest),
    threads: Array.contains(checks, 'open_threads') ? owedThreads(pullRequest, options) : [],
    unready: Array.contains(checks, 'ready_when_finished') && isFinished(pullRequest, options),
  };

  return Option.liftPredicate(owed, owesAnything);
};

/**
 * The push section: how many commits the pull request lacks, or that git gives no count of them, with git's words, and
 * the push that brings them, from `HEAD` when the branch is checked out.
 */
const pushSection = (owed: OwedCurrency, remote: string) => {
  const { branch, checkedOut, pullRequest } = owed.request;
  const copy = branch === pullRequest.head ? '' : ` (${branch} is a worktree copy of it)`;
  const push = `git push ${remote} ${checkedOut ? 'HEAD' : branch}:${pullRequest.head}`;

  const section = Result.match(owed.ahead, {
    onFailure: (problem) => {
      return `Cannot tell whether \`${branch}\`'s commits are pushed to pull request #${pullRequest.number}${copy}: ${problem}\nPush them: ${push}`;
    },
    onSuccess: (ahead) => {
      return `${ahead} commit(s) ahead of pull request #${pullRequest.number}${copy}: ${push}`;
    },
  });

  return Option.liftPredicate(section, () => {
    return !carriesAll(owed);
  });
};

/**
 * The threads section: each thread that owes an answer, with its place and URL.
 */
const threadsSection = (owed: OwedCurrency) => {
  const listed = Array.map(owed.threads, (thread) => {
    const url = Option.match(thread.url, {
      onNone: Function.constant(''),
      onSome: (found) => {
        return `  ${found}`;
      },
    });

    return `  ${thread.kind}  ${thread.place}${url}`;
  });

  return Option.liftPredicate(`Review threads of #${owed.request.pullRequest.number} owe an answer: reply to each, or resolve the fixed ones.\n${Array.join(listed, '\n')}`, () => {
    return Array.isReadonlyArrayNonEmpty(listed);
  });
};

/**
 * The sections of the reason one pull request gives, each with its fix.
 */
const currencySections = (owed: OwedCurrency, remote: string): readonly string[] => {
  const { number } = owed.request.pullRequest;

  const body = Option.liftPredicate(`The body of #${number} predates its newest commit: bring it up to date with gh pr edit ${number} --body-file <file>.`, () => {
    return owed.staleBody;
  });

  const ready = Option.liftPredicate(`#${number} is finished but still a draft: gh pr ready ${number}, then move its issue to first review.`, () => {
    return owed.unready;
  });

  return Array.getSomes([pushSection(owed, remote), body, threadsSection(owed), ready]);
};

/**
 * The reason of the pull requests that fell behind their branches.
 */
export const currencyReason = (owed: readonly OwedCurrency[], remote: string) => {
  return Array.join(
    Array.flatMap(owed, (one) => {
      return currencySections(one, remote);
    }),
    '\n',
  );
};

/**
 * The state the check blocks once on: per pull request its root, branch, tip, head and every finding.
 */
export const currencyState = (owed: readonly OwedCurrency[]) => {
  const states = Array.map(owed, (one) => {
    const { request } = one;

    const threads = Array.map(one.threads, (thread) => {
      return `${thread.kind} ${thread.place}`;
    });

    const ahead = Result.match(one.ahead, {
      onFailure: Function.identity,
      onSuccess: globalThis.String,
    });

    return Array.join([request.root, request.branch, request.tip, request.pullRequest.headSha, ahead, `${one.staleBody}`, `${one.unready}`, ...threads], '|');
  });

  return Array.join(states, '\n');
};
