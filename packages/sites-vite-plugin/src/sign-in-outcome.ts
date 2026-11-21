import { Data, type Option } from 'effect';

/**
 * One edit of a forwarded request's headers: the header is removed, then set to the value if there is one.
 */
export type HeaderEdit = readonly [name: string, value: Option.Option<string>];

/**
 * What the development server does with a request: forward it to the application with its headers edited, or answer
 * it itself with a status and headers and no body.
 */
export type SignInOutcome = Data.TaggedEnum<{
  readonly Forward: { readonly edits: readonly HeaderEdit[] };
  readonly Respond: { readonly headers: Readonly<Record<string, string>>; readonly status: number };
}>;

/**
 * Constructors and matchers of {@link SignInOutcome}.
 */
export const SIGN_IN_OUTCOME = Data.taggedEnum<SignInOutcome>();

/**
 * Headers of every answer the server gives itself: personal to the browser and never stored.
 */
export const PRIVATE_NO_STORE = { 'cache-control': 'private, no-store' };

/**
 * An answer without a body and without further headers, such as a refusal.
 */
export const bareAnswer = (status: number) => {
  return SIGN_IN_OUTCOME.Respond({ headers: PRIVATE_NO_STORE, status });
};
