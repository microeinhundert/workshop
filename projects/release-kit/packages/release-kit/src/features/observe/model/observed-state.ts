import { Schema } from 'effect';

/**
 * One Project's durable state as `observe` reads it in one snapshot: its tags, GitHub Releases and Deployments, registry
 * versions, each lane's current release, pending changesets, the open release pull request and the workspace graph.
 * Nothing is observed yet, so it holds no field; each field comes with the platform service that reads it.
 */
export const ObservedStateSchema = Schema.Struct({});

/**
 * An observed state.
 */
export type ObservedState = typeof ObservedStateSchema.Type;

/**
 * The state of a run that observes nothing, which plans no release.
 */
export const EMPTY_OBSERVED_STATE: ObservedState = {};
