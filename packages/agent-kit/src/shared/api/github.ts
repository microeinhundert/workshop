import { PROCESS_GRACE, runBoundedProcess } from '@microeinhundert/effect-kit';
import { Array, Context, Duration, Effect, Function, Layer, Option, pipe, Schema, Stream, String, Tuple } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { GitHubFailed } from '#src/shared/model/gate-failures.ts';

/**
 * How many items a page of a list holds at most, which the commands ask for (`per_page=100`).
 */
const PAGE_SIZE = 100;

/**
 * The program that reads GitHub.
 */
const GH = 'gh';

/**
 * The most pages of a list a read follows: 100 pages of 100 items, far above what a pull request or a commit has.
 */
const MOST_PAGES = 100;

/**
 * How long `gh` may take for one call.
 */
const CALL_DEADLINE = Duration.seconds(60);

/**
 * Decodes the text of a JSON answer.
 */
const decodeJson = Schema.decodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * The first line of what `gh` wrote to standard error, which names the refusal.
 */
const firstLine = (text: string) => {
  return pipe(String.trim(text), String.split('\n'), Array.headNonEmpty);
};

/**
 * Reads a REST path through `gh api`, which takes its token from `GH_TOKEN` or `GITHUB_TOKEN` of the environment: the
 * answer as parsed JSON, failing with `GitHubFailed` where `gh` cannot run, does not end in time, exits non-zero or
 * prints something else.
 */
const ghGet = (childProcessSpawner: ChildProcessSpawner.ChildProcessSpawner['Service']) => {
  return Effect.fn('GitHub.get')(function* (path: string) {
    const run = yield* runBoundedProcess(
      ChildProcess.make(GH, ['api', path], {
        forceKillAfter: PROCESS_GRACE,
        stdin: 'ignore',
      }),
      CALL_DEADLINE,
    ).pipe(
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, childProcessSpawner),
      Effect.mapError((failure) => {
        return GitHubFailed.make({
          message: `gh api ${path} did not finish: ${failure.message}`,
        });
      }),
    );

    if (run.exitCode !== 0) {
      return yield* GitHubFailed.make({
        message: `gh api ${path} exited with ${run.exitCode}: ${firstLine(run.stderr)}`,
      });
    }

    return yield* decodeJson(run.stdout).pipe(
      Effect.mapError((failure) => {
        return GitHubFailed.make({
          message: `gh api ${path} did not print JSON: ${failure.message}`,
        });
      }),
    );
  });
};

/**
 * The decoder of an answer, which `Schema.decodeUnknownEffect` builds from a schema; a read's answer is JSON.
 */
export type AnswerDecoder<Answer> = (answer: Schema.Json) => Effect.Effect<Answer, Schema.SchemaError>;

/**
 * The read of a path's answer.
 */
type Read = <Answer>(path: string, decode: AnswerDecoder<Answer>) => Effect.Effect<Answer, GitHubFailed>;

/**
 * What a paginated read asks for: the path of the list, the decoder of one page and how the items are taken from a
 * page (`check_runs` of a check-runs page).
 */
interface PagesRequest<Page, Item> {
  readonly decode: AnswerDecoder<Page>;
  readonly itemsOf: (page: Page) => readonly Item[];
  readonly path: string;
}

/**
 * A function that reads a path of GitHub's REST API as JSON.
 */
type Get = (path: string) => Effect.Effect<Schema.Json, GitHubFailed>;

/**
 * The read of a path's answer, decoded by the decoder the caller passes.
 */
const readFrom = (get: Get) => {
  return Effect.fn('GitHub.read')(function* <Answer>(path: string, decode: AnswerDecoder<Answer>) {
    const answer = yield* get(path);

    return yield* decode(answer).pipe(
      Effect.mapError((failure) => {
        return GitHubFailed.make({
          message: `GitHub's answer to ${path} is not what the commands expect: ${failure.message}`,
        });
      }),
    );
  });
};

/**
 * What a paginated read asks for: the path of the list, the decoder of one page, how the items are taken from a page
 * (`check_runs` of a check-runs page) and, where a page states how many items the list holds (`total_count`), how to
 * read that.
 */
interface PagesRequest<Page, Item> {
  readonly decode: AnswerDecoder<Page>;
  readonly itemsOf: (page: Page) => readonly Item[];
  readonly path: string;
  readonly totalOf?: (page: Page) => number;
}

/**
 * The pages of a list, each read (`per_page=100&page=N`) when the stream reaches it, up to {@link MOST_PAGES}: a page
 * that holds fewer than a full page is the last, and a list that runs on past the cap fails instead of being cut short.
 */
const pagesStream = <Page, Item>(read: Read, request: PagesRequest<Page, Item>) => {
  const separator = pipe(request.path, String.includes('?')) ? '&' : '?';

  return Stream.paginate(
    1,
    Effect.fnUntraced(function* (number: number) {
      const page = yield* read(`${request.path}${separator}per_page=${PAGE_SIZE}&page=${number}`, request.decode);

      if (request.itemsOf(page).length < PAGE_SIZE) {
        return Tuple.make([page], Option.none<number>());
      }

      if (number >= MOST_PAGES) {
        return yield* GitHubFailed.make({
          message: `${request.path} has more than ${MOST_PAGES} pages of ${PAGE_SIZE}, which the commands do not read.`,
        });
      }

      return Tuple.make([page], Option.some(number + 1));
    }),
  );
};

/**
 * Every item of a paginated list. Where the pages state a total, fewer items than the last page's total fail the read,
 * since a short page that is not the last would hide the items after it.
 */
const pagesFrom = (get: Get) => {
  const read = readFrom(get);

  return Effect.fn('GitHub.pages')(function* <Page, Item>(request: PagesRequest<Page, Item>) {
    const pages = yield* Stream.runCollect(pagesStream(read, request));
    const items = Array.flatMap(pages, request.itemsOf);

    const total = Option.flatMap(Option.fromUndefinedOr(request.totalOf), (totalOf) => {
      return Option.map(Array.last(pages), totalOf);
    });

    if (
      Option.exists(total, (stated) => {
        return items.length < stated;
      })
    ) {
      return yield* GitHubFailed.make({
        message: `${request.path} lists ${items.length} items, fewer than the ${Option.getOrElse(total, Function.constant(0))} it states.`,
      });
    }

    return items;
  });
};

/**
 * The reads of GitHub's REST API from one function that reads a path: the answer to a path and every item of a
 * paginated list, each decoded by the decoder the caller passes.
 */
const fromGet = (get: Get) => {
  return {
    pages: pagesFrom(get),
    read: readFrom(get),
  };
};

/**
 * GitHub's REST API as the agent's commands read it, through `gh api`.
 */
export class GitHub extends Context.Service<GitHub>()('@microeinhundert/agent-kit/shared/api/github', {
  make: Effect.gen(function* () {
    const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

    return fromGet(ghGet(childProcessSpawner));
  }),
}) {
  /**
   * The live service over the process spawner, which `NodeServices.layer` provides.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);

  /**
   * A service whose reads of a path are the given function, the seam the tests script.
   */
  static readonly layerFrom = (get: Get) => {
    return Layer.succeed(this, this.of(fromGet(get)));
  };
}
