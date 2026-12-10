import { Context, type Option } from 'effect';

import type { Policy } from '#src/features/hook/model/policy.ts';
import type { ProjectResolver } from '#src/features/project/model/project-resolver.ts';
import type { PolicyScope } from '#src/features/project/model/stacks.ts';

/**
 * The folder a configured Policy works in, given to its `run`: the root of its `stack` or `whenFile` (the nearest
 * folder up to the repository root that holds a marker, from each file a tool call touches, else from the session's
 * folder), else the repository root.
 */
export interface PolicyRootValue {
  readonly root: string;
}

/**
 * The service through which a configured Policy's `run` reads the folder it works in; the kit provides it for every
 * call it runs the Policy for.
 */
export class PolicyRoot extends Context.Service<PolicyRoot, PolicyRootValue>()('@microeinhundert/harness-kit/features/project/model/policy-root/PolicyRoot') {}

/**
 * The services the kit gives the `run` of every Policy of a configuration: its root and the project resolver.
 */
export type PolicyServices = PolicyRoot | ProjectResolver;

/**
 * A Policy as a configuration lists it, before it is placed: its `run` and `afterVerdict` read {@link PolicyServices}
 * beside the given services.
 */
export interface ConfiguredPolicy<Requirements = never> extends Policy<PolicyServices | Requirements> {
  /**
   * The kinds of project it runs for, from its entry's `projectKind` (absent: every kind, and a repository the catalog
   * does not resolve).
   */
  readonly projectKinds?: readonly string[];
  /**
   * Where it runs, from its entry's `stack` or `whenFile` (none: the whole repository).
   */
  readonly scope: Option.Option<PolicyScope>;
}
