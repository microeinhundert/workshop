// oxlint-disable eslint/no-restricted-imports -- by path, as harness.config.ts says

import { Array, Effect, Function, Number, Option, pipe, Predicate, Schema, String } from '@microeinhundert/harness-kit/effect';

import { matchesAny } from './bash-calls.ts';
import { printed } from './processes.ts';

/**
 * The repository whose pull requests the `merge-target` Policy answers for.
 */
export const REPOSITORY = 'microeinhundert/workshop';

/**
 * What makes a pull request into `main` low-risk, so that an agent may merge it (#3382): the one place the owner
 * changes a limit, a check's name or a guarded path. A pull request that breaks any of it is the owner's to merge.
 */
const LOW_RISK = {
  /**
   * The checks that passed on the pull request's head commit: the ones `main`'s ruleset requires, so that GitHub
   * refuses no merge the Policy let pass. Each stands under the name of its job in `.github/workflows/ci.yml` or
   * `pull-request-title.yml`, which is the name of its check run.
   */
  checks: ['Tasks', 'Coverage', 'Workflows', 'Title'],
  /**
   * The files an agent's merge may not change: what tells an agent what to do, what decides what it may do, what
   * checks its work, what is installed and released, and what CI cannot run. Each pattern is searched in a path from
   * the repository root, so that one for a place at the root starts with `^` and one for a name at any depth with
   * `(?:^|\/)`, and in any case of its letters, since the disk of the owner's Mac takes `agents.md` for `AGENTS.md`.
   * A renamed file counts under both of its names.
   */
  guardedPaths: [
    // Workflows, hooks and the scripts they run.
    /^\.github\//iu,
    /^\.githooks\//iu,
    /^scripts\//iu,
    // The harness: its configuration, its Policies and the kit that runs them.
    /^harness\.config\.ts$/iu,
    /^tooling\/harness\//iu,
    /^projects\/harness-kit\//iu,
    // What instructs an agent: the instructions, conventions, settings, skills and MCP servers, the repository's, each
    // project's and each package's.
    /(?:^|\/)\.(?:agents|claude|codex)\//iu,
    /(?:^|\/)\.mcp\.json$/iu,
    /(?:^|\/)(?:AGENTS|CLAUDE)\.md$/iu,
    /(?:^|\/)docs\/agents\//iu,
    /(?:^|\/)docs\/conventions(?:\.md$|\/)/iu,
    // What says what is installed: the dependencies and where they come from, the version of Node, the installed skills
    // and the plugins of a native app.
    /(?:^|\/)package(?:-lock)?\.json$/iu,
    /(?:^|\/)\.npmrc$/iu,
    /(?:^|\/)\.(?:node-version|nvmrc)$/iu,
    /^skills-lock\.json$/iu,
    /\.u(?:project|plugin)$/iu,
    // What is released and how, with the release tool, which runs with the rights to publish, and the packages it is
    // built from, those of the checks below among them.
    /(?:^|\/)release\.config\.ts$/iu,
    /^\.changeset\/config\.json$/iu,
    /^projects\/release-kit\//iu,
    /^packages\/(?:bundle-freshness|effect-kit|git|kit-foundation|workspaces)\//iu,
    // The checks and what they hold.
    /^(?:projects|packages)\/workspace-checks\//iu,
    /^packages\/(?:repository-checks|oxlint-config|architecture-lint|test-kit|typescript-config)\//iu,
    /(?:^|\/)workspace-checks\.(?:config\.ts|baseline\.json)$/iu,
    /(?:^|\/)turbo\.json$/iu,
    // The settings of the type check, and of lint, format, tests, coverage and React Doctor. A file of another name
    // that a tool prefers to the one in place counts too, such as a `vitest.config.ts` beside a `vite.config.ts`.
    /(?:^|\/)tsconfig(?:\.[^/]*)?\.json$/iu,
    /(?:^|\/)(?:vite|vitest|oxfmt|doctor|model-checks)\.config\.(?:[cm]?[jt]s|json)$/iu,
    /(?:^|\/)\.(?:oxlintrc|oxfmtrc)\.jsonc?$/iu,
    /(?:^|\/)\.clang-(?:format|tidy)$/iu,
    // The files a lint or a format run passes over, and what else it reads its layout from.
    /(?:^|\/)\.(?:gitignore|oxlintignore|eslintignore|prettierignore|editorconfig)$/iu,
    // What CI cannot run: the native sources, shaders and settings of a project's app.
    /^projects\/[^/]+\/apps\/[^/]+\/(?:Source|Shaders|Config)\//iu,
  ],
  /**
   * The most files the pull request may change.
   */
  mostFiles: 15,
  /**
   * The most lines the pull request may change, added and deleted ones counted together.
   */
  mostLines: 300,
  /**
   * What the branch of a release pull request starts with, as `releaseBranch` of release-kit names it
   * (`changeset-release/<project>`).
   */
  releaseBranch: 'changeset-release/',
};

/**
 * The most items GitHub puts on one page of an answer.
 */
const PAGE_SIZE = 100;

/**
 * What `gh api` prints for an endpoint of the repository, cut down to the fields a rule reads by a `jq` filter that
 * writes them as one line of JSON for each page; the empty text when `gh` cannot be started. With `paginated` it asks
 * for every page of the answer, else for the first alone. A failed call prints GitHub's error, or nothing, in place of
 * the answer, which no decoder below takes for one, so no failure needs a report of its own: the merge is refused for
 * it, and the refusal says what GitHub did not say.
 */
const asked = (endpoint: string, filter: string, paginated = false) => {
  // oxlint-disable-next-line house/no-raw-git-command -- the kit's own Effect only, as `printed` says
  return Effect.orElseSucceed(printed('gh', ['api', `repos/${REPOSITORY}/${endpoint}`, '--jq', filter, ...(paginated ? ['--paginate'] : [])]), Function.constant(''));
};

/**
 * How many of something GitHub counts: a whole number, and none below zero, which no count is.
 */
const CountSchema = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));

/**
 * What the Policy reads of a pull request.
 */
const PullRequestSchema = Schema.Struct({
  /**
   * How many lines it adds.
   */
  additions: CountSchema,
  /**
   * The branch it merges into.
   */
  base: Schema.String,
  /**
   * How many lines it deletes.
   */
  deletions: CountSchema,
  /**
   * How many files it changes.
   */
  files: CountSchema,
  /**
   * The branch it merges.
   */
  head: Schema.String,
  /**
   * Its head commit, which the checks ran on, `main` is compared with and a merge into `main` names. It becomes part
   * of an endpoint, so it is held to a commit's hash.
   */
  sha: Schema.String.check(Schema.isPattern(/^[0-9a-f]{40,64}$/u)),
});

/**
 * What the Policy reads of a pull request.
 */
export type PullRequest = typeof PullRequestSchema.Type;

/**
 * The `jq` filter that cuts a pull request down to {@link PullRequestSchema}.
 */
const PULL_REQUEST_FILTER = '{additions, base: .base.ref, deletions, files: .changed_files, head: .head.ref, sha: .head.sha}';

/**
 * A pull request from the line `gh` printed for it; none for any other text.
 */
const decodePullRequest = Schema.decodeOption(Schema.fromJsonString(PullRequestSchema));

/**
 * What GitHub says of a pull request; none when `gh` cannot be started, fails or answers anything else.
 */
export const pullRequestOf = (number: string) => {
  return Effect.map(asked(`pulls/${number}`, PULL_REQUEST_FILTER), decodePullRequest);
};

/**
 * The check runs of a commit: how many GitHub counts, and those on the first page of its answer, each run the latest
 * of its name in its suite. A workflow that ran more than once for the commit, as for an edited title or a draft made
 * ready, has a suite and so a run for each time.
 */
const CheckRunsSchema = Schema.Struct({
  runs: Schema.Array(
    Schema.Struct({
      /**
       * The GitHub App that reported the run; GitHub Actions is `github-actions`.
       */
      app: Schema.String,
      /**
       * How the run ended, `success` for a check that passed; null while it runs.
       */
      conclusion: Schema.NullOr(Schema.String),
      /**
       * The run's number, which GitHub counts up, so that the later of two runs has the higher one.
       */
      id: Schema.Int,
      name: Schema.String,
    }),
  ),
  total: CountSchema,
});

/**
 * A check run as the Policy reads it.
 */
type CheckRun = (typeof CheckRunsSchema.Type)['runs'][number];

/**
 * The `jq` filter that cuts the check runs of a commit down to {@link CheckRunsSchema}.
 */
const CHECK_RUNS_FILTER = '{runs: [.check_runs[] | {app: .app.slug, conclusion, id, name}], total: .total_count}';

/**
 * The check runs of a commit from the line `gh` printed for them; none for any other text.
 */
const decodeCheckRuns = Schema.decodeOption(Schema.fromJsonString(CheckRunsSchema));

/**
 * How far a commit is behind `main`, in commits.
 */
const ComparisonSchema = Schema.Struct({
  behind: CountSchema,
});

/**
 * The `jq` filter that cuts the comparison of `main` with a commit down to {@link ComparisonSchema}.
 */
const COMPARISON_FILTER = '{behind: .behind_by}';

/**
 * A comparison from the line `gh` printed for it; none for any other text.
 */
const decodeComparison = Schema.decodeOption(Schema.fromJsonString(ComparisonSchema));

/**
 * The reviews on the first page of a pull request's, oldest first.
 */
const ReviewsSchema = Schema.Struct({
  reviews: Schema.Array(
    Schema.Struct({
      /**
       * The id of the user who wrote the review.
       */
      reviewer: Schema.Int,
      state: Schema.Literals(['APPROVED', 'CHANGES_REQUESTED', 'COMMENTED', 'DISMISSED', 'PENDING']),
    }),
  ),
});

/**
 * A review as the Policy reads it.
 */
type Review = (typeof ReviewsSchema.Type)['reviews'][number];

/**
 * The `jq` filter that cuts the reviews of a pull request down to {@link ReviewsSchema}.
 */
const REVIEWS_FILTER = '{reviews: [.[] | {reviewer: .user.id, state}]}';

/**
 * Reviews from the line `gh` printed for them; none for any other text.
 */
const decodeReviews = Schema.decodeOption(Schema.fromJsonString(ReviewsSchema));

/**
 * One page of the files a pull request changes.
 */
const ChangedFilesSchema = Schema.Array(
  Schema.Struct({
    /**
     * The file's path from the repository root, the new one of a file that moved. No path is empty.
     */
    filename: Schema.NonEmptyString,
    /**
     * The path a renamed or copied file came from; null for any other file, which GitHub names no old path of. No
     * path is empty.
     */
    previous_filename: Schema.NullOr(Schema.NonEmptyString),
    /**
     * What the pull request does with the file: one of the states GitHub's reference lists for a file of a pull
     * request. Any other is none the Policy knows the meaning of, and makes the answer unreadable.
     */
    status: Schema.Literals(['added', 'removed', 'modified', 'renamed', 'copied', 'changed', 'unchanged']),
  }),
);

/**
 * A changed file as the Policy reads it.
 */
type ChangedFile = (typeof ChangedFilesSchema.Type)[number];

/**
 * The `jq` filter that cuts a page of a pull request's files down to {@link ChangedFilesSchema}. It leaves a missing
 * old path in the answer, as null, for the Policy to judge.
 */
const CHANGED_FILES_FILTER = '[.[] | {filename, previous_filename, status}]';

/**
 * A page of changed files from the line `gh` printed for it; none for any other text.
 */
const decodeChangedFiles = Schema.decodeOption(Schema.fromJsonString(ChangedFilesSchema));

/**
 * The changed files `gh` printed, a page on each line; none where a line is anything else.
 */
const changedFilesOf = (answer: string) => {
  return pipe(
    answer,
    String.split('\n'),
    Array.map((page) => {
      return decodeChangedFiles(page);
    }),
    Option.all,
    Option.map(Array.flatten),
  );
};

/**
 * What a pull request does with a file that came from another path.
 */
const MOVED: readonly ChangedFile['status'][] = ['renamed', 'copied'];

/**
 * Whether GitHub left out the path a file came from: a renamed or a copied file with no old path, which may be a
 * guarded one.
 */
const lacksOldPath = ({ previous_filename, status }: ChangedFile) => {
  return Array.contains(MOVED, status) && Predicate.isNull(previous_filename);
};

/**
 * The paths a changed file stands under: its own, and the one it came from where it has one.
 */
const pathsOf = ({ filename, previous_filename }: ChangedFile) => {
  return [filename, ...Array.fromNullishOr(previous_filename)];
};

/**
 * Why a pull request is not low-risk, as the end of the sentence that refuses its merge; none where a rule holds.
 */
type Finding = Option.Option<string>;

/**
 * Finds a release pull request, by the branch release-kit rewrites it on.
 */
const releaseFinding = ({ head }: PullRequest): Finding => {
  if (pipe(head, String.startsWith(LOW_RISK.releaseBranch))) {
    return Option.some(`it is a release pull request, on ${head}`);
  }

  return Option.none();
};

/**
 * Finds a pull request that says it changes no file: there is nothing in it to merge, and nothing the rules could be
 * held against.
 */
const emptyFinding = ({ files }: PullRequest): Finding => {
  if (files === 0) {
    return Option.some('it changes no file');
  }

  return Option.none();
};

/**
 * Finds a pull request that changes more lines or more files than a low-risk one may.
 */
const sizeFinding = ({ additions, deletions, files }: PullRequest): Finding => {
  const lines = Number.sum(additions, deletions);

  if (lines > LOW_RISK.mostLines || files > LOW_RISK.mostFiles) {
    return Option.some(`it changes too much: ${lines} of at most ${LOW_RISK.mostLines} lines, ${files} of at most ${LOW_RISK.mostFiles} files`);
  }

  return Option.none();
};

/**
 * Whether a run did any work: a skipped one, as the run for a draft is, did none, and says nothing of the commit.
 */
const hasRun = ({ conclusion }: CheckRun) => {
  return conclusion !== 'skipped';
};

/**
 * Whether a check passed, by its runs on one commit: the latest of those that did any work ended in success. An
 * earlier run says nothing, such as the failed one of a title since corrected or the cancelled one of an edit that
 * another followed, and neither does a skipped one, which GitHub may number after the run that started with it. A
 * latest run that failed, was cancelled or has not ended keeps the check from passing, and so does a check with no
 * run but skipped ones. `main`'s ruleset reads the latest run too, and takes a skipped one for passed, so it refuses
 * nothing this lets pass.
 */
const hasPassed = (runs: readonly CheckRun[]) => {
  return pipe(
    runs,
    Array.filter(hasRun),
    Array.sortWith(({ id }) => {
      return id;
    }, Number.Order),
    Array.last,
    Option.exists(({ conclusion }) => {
      return conclusion === 'success';
    }),
  );
};

/**
 * Finds the first required check that did not pass ({@link hasPassed}) on the pull request's head commit, by the runs
 * GitHub Actions reported under its name. It refuses a commit with more check runs than one page holds, whose required
 * ones may stand on another.
 */
const checksFinding = Effect.fnUntraced(function* ({ sha }: PullRequest) {
  const answer = yield* asked(`commits/${sha}/check-runs?per_page=${PAGE_SIZE}`, CHECK_RUNS_FILTER);
  const checkRuns = decodeCheckRuns(answer);

  if (Option.isNone(checkRuns) || checkRuns.value.total !== checkRuns.value.runs.length) {
    return Option.some('GitHub did not say which checks ran on its head commit');
  }

  const { runs } = checkRuns.value;

  return Option.map(
    Array.findFirst(LOW_RISK.checks, (check) => {
      const reported = Array.filter(runs, ({ app, name }) => {
        return app === 'github-actions' && name === check;
      });

      return !hasPassed(reported);
    }),
    (check) => {
      return `the check ${check} has not passed on its head commit`;
    },
  );
});

/**
 * Finds a pull request whose head commit does not hold `main`'s tip, so that what the checks tested is not what `main`
 * becomes.
 */
const behindFinding = Effect.fnUntraced(function* ({ sha }: PullRequest) {
  const answer = yield* asked(`compare/main...${sha}?per_page=1`, COMPARISON_FILTER);
  const comparison = decodeComparison(answer);

  if (Option.isNone(comparison)) {
    return Option.some("GitHub did not say whether its branch holds main's tip");
  }

  const { behind } = comparison.value;

  if (behind > 0) {
    return Option.some(`its branch is ${behind} commits behind main`);
  }

  return Option.none<string>();
});

/**
 * Whether a review approves the pull request or asks for changes; a comment, a dismissed review and one not yet sent
 * do neither, and leave what its reviewer said before standing.
 */
const isDeciding = ({ state }: Review) => {
  return state === 'APPROVED' || state === 'CHANGES_REQUESTED';
};

/**
 * Finds a review that asks for changes, as the last word of its reviewer: a later approval by the same reviewer takes
 * it back. It refuses a pull request with a full page of reviews, which may have more on the next.
 */
const reviewsFinding = Effect.fnUntraced(function* (number: string) {
  const answer = yield* asked(`pulls/${number}/reviews?per_page=${PAGE_SIZE}`, REVIEWS_FILTER);
  const page = decodeReviews(answer);

  if (Option.isNone(page) || page.value.reviews.length >= PAGE_SIZE) {
    return Option.some('GitHub did not say what all of its reviews ask for');
  }

  const lastWords = pipe(
    page.value.reviews,
    Array.filter(isDeciding),
    Array.reverse,
    Array.dedupeWith((later, earlier) => {
      return later.reviewer === earlier.reviewer;
    }),
  );

  const asksForChanges = Array.some(lastWords, ({ state }) => {
    return state === 'CHANGES_REQUESTED';
  });

  if (asksForChanges) {
    return Option.some('a review asks for changes');
  }

  return Option.none<string>();
});

/**
 * Whether a path is one of the guarded ones.
 */
const isGuarded = matchesAny(LOW_RISK.guardedPaths);

/**
 * Finds the first guarded file the pull request changes, a file counted under the path it came from too, whatever the
 * pull request does with it. It refuses an answer that names another number of files than the pull request says it
 * changes, and one that leaves out where a renamed or a copied file came from. The count shows that the list is as
 * long as the pull request said: no page is missing from it, and it is not cut off where GitHub stops listing. It
 * does not show that the list is of the commit the Policy read, since a push may come between the two answers. The
 * pin (`merge-target.ts`) makes GitHub refuse the merge once the head is another commit than the one read; it does
 * not cover a head that moves away and is forced back while the Policy reads, whose list may be the one of the commit
 * in between.
 */
const guardedFinding = Effect.fnUntraced(function* (number: string, { files }: PullRequest) {
  const answer = yield* asked(`pulls/${number}/files?per_page=${PAGE_SIZE}`, CHANGED_FILES_FILTER, true);
  const changed = changedFilesOf(answer);

  if (Option.isNone(changed) || changed.value.length !== files || Array.some(changed.value, lacksOldPath)) {
    return Option.some('GitHub did not name every file it changes');
  }

  const guarded = pipe(changed.value, Array.flatMap(pathsOf), Array.findFirst(isGuarded));

  return Option.map(guarded, (path) => {
    return `it changes a guarded file, ${path}`;
  });
});

/**
 * Why a pull request into `main` is not low-risk ({@link LOW_RISK}), as the first rule it breaks; none for a low-risk
 * one. First come the three rules its own answer decides, that it is no release pull request, changes a file and is
 * small, which cost no further question, then the four that each ask GitHub once more, all at once: the required
 * checks, `main`'s tip, the reviews and the guarded files. A rule GitHub does not answer for is broken.
 */
export const lowRiskFinding = Effect.fnUntraced(function* (number: string, pullRequest: PullRequest) {
  const known = Option.firstSomeOf([releaseFinding(pullRequest), emptyFinding(pullRequest), sizeFinding(pullRequest)]);

  if (Option.isSome(known)) {
    return known;
  }

  const findings = yield* Effect.all([checksFinding(pullRequest), behindFinding(pullRequest), reviewsFinding(number), guardedFinding(number, pullRequest)], {
    concurrency: 'unbounded',
  });

  return Option.firstSomeOf(findings);
});
