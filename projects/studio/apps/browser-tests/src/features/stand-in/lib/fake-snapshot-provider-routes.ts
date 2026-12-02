import { Effect, Layer, Option, Schema } from 'effect';
import { HttpRouter, HttpServerRequest, HttpServerResponse } from 'effect/http';

import { COMMONS_FIRST_PAGE_ID, commonsDetailAnswer, commonsSearchAnswer } from '#src/features/stand-in/model/commons-answers.ts';

/**
 * Path prefix the stand-in serves the Commons API under; redirected Commons requests arrive below it.
 */
export const COMMONS_PREFIX = '/commons';

/**
 * Path prefix the stand-in serves the Openverse API under; redirected Openverse requests arrive below it.
 */
export const OPENVERSE_PREFIX = '/openverse';

/**
 * What an Openverse search with no results answers: the fake Openverse holds no photograph, so the gallery shows the
 * fake Commons's alone.
 */
const OPENVERSE_EMPTY_ANSWER = {
  page: 1,
  page_count: 0,
  page_size: 20,
  result_count: 0,
  results: [],
};

/**
 * The query of a Commons detail request: the page id of the file it asks about.
 */
const DetailQuerySchema = Schema.Struct({
  pageids: Schema.FiniteFromString,
});

/**
 * Reads the page id of a Commons detail request from its query.
 */
const detailQuery = HttpServerRequest.schemaSearchParams(DetailQuerySchema);

/**
 * Answers a JSON document.
 */
const jsonAnswer = HttpServerResponse.schemaJson(Schema.Unknown);

/**
 * Answers a Commons API request: the detail of the photograph its `pageids` names, or, without them, a file search,
 * which finds the same photographs whatever it asks for.
 */
const answerCommons = Effect.gen(function* () {
  const detail = yield* Effect.option(detailQuery);

  if (Option.isSome(detail) && detail.value.pageids >= COMMONS_FIRST_PAGE_ID) {
    return yield* Effect.orDie(jsonAnswer(commonsDetailAnswer(detail.value.pageids)));
  }

  return yield* Effect.orDie(jsonAnswer(commonsSearchAnswer));
});

/**
 * Answers an Openverse search: no result.
 */
const answerOpenverse = Effect.orDie(jsonAnswer(OPENVERSE_EMPTY_ANSWER));

/**
 * The snapshot providers the Site calls, answered locally: the Commons API finds the same photographs for any search
 * and answers each one's detail, and Openverse finds none, so the gallery is the same on every run and no request
 * reaches Wikimedia or Openverse.
 */
export const fakeSnapshotProviderRoutes = Layer.mergeAll(HttpRouter.add('GET', `${COMMONS_PREFIX}/w/api.php`, answerCommons), HttpRouter.add('GET', `${OPENVERSE_PREFIX}/v1/images/`, answerOpenverse));
