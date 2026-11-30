import { Data, type Option } from 'effect';

/**
 * One edit of a forwarded request's headers: the header is removed, then set to the value if there is one.
 */
export type HeaderEdit = readonly [name: string, value: Option.Option<string>];

/**
 * Statuses of the answers the development server gives itself: `204` for a prefetch, `302` and `303` for the redirect
 * after signing in or out, `403` for a request that may not sign in, `405` for a method a sign-in path does not allow,
 * and `501` for the callback only the Sites platform completes.
 */
type AnswerStatus = 204 | 302 | 303 | 403 | 405 | 501;

/**
 * What the development server does with a request: forward it to the application with its headers edited, or answer
 * it itself with a status and headers and no body.
 */
export type SignInOutcome = Data.TaggedEnum<{
  readonly Forward: {
    readonly edits: readonly HeaderEdit[];
  };
  readonly Respond: {
    readonly headers: {
      readonly [key: string]: string;
    };
    readonly status: AnswerStatus;
  };
}>;

/**
 * Constructors and matchers of {@link SignInOutcome}.
 */
export const SIGN_IN_OUTCOME = Data.taggedEnum<SignInOutcome>();

/**
 * Headers of every answer the server gives itself: personal to the browser and never stored.
 */
export const PRIVATE_NO_STORE = {
  'cache-control': 'private, no-store',
};

/**
 * An answer without a body and without further headers, such as a refusal.
 */
export const bareAnswer = (status: AnswerStatus) => {
  return SIGN_IN_OUTCOME.Respond({
    headers: PRIVATE_NO_STORE,
    status,
  });
};
