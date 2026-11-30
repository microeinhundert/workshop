import { Array, Function, Option } from 'effect';

import type { RefusalKind } from '#src/shared/model/protocol-message.ts';

/**
 * Why a `gh` call failed, as the protocol's refusal kinds read it: what it names does not exist (`not_found`), the
 * account may not do it (`auth`), the request is wrong (`invalid`), GitHub could not be reached (`network`), or `gh`
 * itself could not do its work here, not signed in for one (`setup`).
 */
export type GhFailureKind = 'setup' | Exclude<RefusalKind, 'unsupported'>;

/**
 * The exit code `gh` ends with when no account is signed in.
 */
const SIGNED_OUT_EXIT_CODE = 4;

/**
 * What `gh` writes on standard error for each kind of refusal, in the order they are tried: a REST status (`gh: Not
 * Found (HTTP 404)`), a GraphQL error (`GraphQL: Could not resolve to a PullRequest with the number of 9.`) or a
 * connection failure.
 */
const REFUSALS: readonly {
  readonly kind: GhFailureKind;
  readonly pattern: RegExp;
}[] = [
  {
    kind: 'not_found',
    pattern: /HTTP 404|GraphQL: Could not resolve to an? /u,
  },
  {
    kind: 'auth',
    pattern: /HTTP 40[13]|Bad credentials|Resource not accessible by/u,
  },
  {
    kind: 'network',
    pattern: /HTTP 5\d\d|error connecting to|could not resolve host|dial tcp|i\/o timeout|connection refused|TLS handshake/iu,
  },
  {
    kind: 'invalid',
    pattern: /HTTP 4\d\d|GraphQL: /u,
  },
];

/**
 * Why a `gh` call that exited with the given code and standard error failed: `setup` when no account is signed in or
 * the error is none of the refusals `gh` reports for GitHub's answers.
 */
export const ghFailureKind = (exitCode: number, stderr: string): GhFailureKind => {
  if (exitCode === SIGNED_OUT_EXIT_CODE) {
    return 'setup';
  }

  return Array.findFirst(REFUSALS, (refusal) => {
    return refusal.pattern.test(stderr);
  }).pipe(
    Option.map((refusal) => {
      return refusal.kind;
    }),
    Option.getOrElse(Function.constant<GhFailureKind>('setup')),
  );
};
