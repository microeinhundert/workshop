/**
 * The branches the team shares: work is cut from and merged into them, never done on them, which the stop checks of
 * saved work and pull requests read. The kit's default shares only the repository's default branch (the one
 * `origin/HEAD` names, else `main`), so the reference configuration names its three branches itself.
 */
export const SHARED_BRANCHES = ['main', 'next', 'preview'];

/**
 * The deploy branches, one per target, which are left to the deploy tooling.
 */
export const DEPLOY_BRANCHES = ['preview/*'];

/**
 * The tracker project whose keys (`PROJ-123`) name issues in branch names, replies and pull requests.
 */
export const TRACKER_PROJECT = 'PROJ';

/**
 * The second cluster CLI, whose cluster commands sit under `k8s` (or a short alias).
 */
export const SECOND_CLUSTER_CLI = 'opsctl';
