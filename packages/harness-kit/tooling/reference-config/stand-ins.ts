/**
 * The branches the team shares: work is cut from and merged into them, and no agent commits or pushes to them. The
 * kit's default shares only the repository's default branch (the one `origin/HEAD` names, else `main`) and counts a
 * branch's commits from it, so the reference harness names its three branches and its base candidates itself.
 */
export const SHARED_BRANCHES = ['main', 'next', 'preview'];

/**
 * The deploy branches, one per target, which the branch and push guards leave to the deploy tooling.
 */
export const DEPLOY_BRANCHES = ['preview/*'];

/**
 * The tracker project whose keys (`PROJ-123`) name issues in branch names, replies and pull requests.
 */
export const TRACKER_PROJECT = 'PROJ';

/**
 * The patterns of a production cluster context, which allows the cluster CLIs nothing but local commands.
 */
export const PRODUCTION_CONTEXTS = ['^prod-', '-prod$'];
