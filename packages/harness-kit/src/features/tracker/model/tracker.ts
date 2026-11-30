import { Context, type Effect } from 'effect';

import type { CREATE_ISSUE_OPERATION, GET_ISSUE_OPERATION, LINK_OPERATION, SEARCH_OPERATION, TRACKER_CAPABILITIES_OPERATION, TRANSITION_OPERATION, UPDATE_OPERATION } from '#src/features/tracker/model/tracker-operations.ts';
import type { ExternalFailure } from '#src/shared/model/protocol-failures.ts';

/**
 * The messages of an operation, as the port reads its input and output from them.
 */
interface OperationMessageTypes {
  readonly request: {
    readonly Type: {
      readonly input: unknown;
    };
  };
  readonly response: {
    readonly Type: {
      readonly output: unknown;
    };
  };
}

/**
 * A call of the given operation: its input to its output, failing as an external call of the protocol does, so an
 * in-process adapter and an executable fail alike and `not_found` stays `ExternalNotFound`.
 */
export type TrackerCall<Definition extends OperationMessageTypes> = (input: Definition['request']['Type']['input']) => Effect.Effect<Definition['response']['Type']['output'], ExternalFailure>;

/**
 * The operations of a tracker (`spec.md` §4), each named as its protocol operation in camelCase. A tracker that does
 * not support one fails it with `ExternalUnsupported`.
 */
export interface TrackerPort {
  readonly capabilities: TrackerCall<typeof TRACKER_CAPABILITIES_OPERATION>;
  readonly createIssue: TrackerCall<typeof CREATE_ISSUE_OPERATION>;
  readonly getIssue: TrackerCall<typeof GET_ISSUE_OPERATION>;
  readonly link: TrackerCall<typeof LINK_OPERATION>;
  readonly search: TrackerCall<typeof SEARCH_OPERATION>;
  readonly transition: TrackerCall<typeof TRANSITION_OPERATION>;
  readonly update: TrackerCall<typeof UPDATE_OPERATION>;
}

/**
 * The port of the issue tracker a project uses: an adapter's layer provides it, such as GitHub Issues
 * (`@studio/harness-kit/github`) or Jira (`@studio/harness-kit/jira`).
 */
export class Tracker extends Context.Service<Tracker, TrackerPort>()('@studio/harness-kit/features/tracker/model/tracker') {}
