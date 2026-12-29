import { shownName } from '#src/shared/model/printed-text.ts';

/**
 * The name Claude Code gives the CodeGraph MCP server's `codegraph_explore` tool, registered as the `codegraph` server.
 */
export const CODEGRAPH_EXPLORE_TOOL = 'mcp__codegraph__codegraph_explore';

/**
 * What a refusal of a call of `codegraph_explore` says: what is wrong and the step that clears it.
 */
export interface ExploreRefusal {
  readonly fix: string;
  readonly reason: string;
}

/**
 * The step that ends with a call of `codegraph_explore` that reads the index of the checkout at `root`.
 */
const askAgain = (root: string) => {
  return `call codegraph_explore again with \`projectPath: "${shownName(root)}"\``;
};

/**
 * The refusal of a call of `codegraph_explore` from an agent in the checkout at `root`
 * that would read the index of `served`, the checkout its MCP server was started in.
 */
export const otherCheckoutRefusal = (served: string, root: string): ExploreRefusal => {
  return {
    fix: `Call codegraph_explore again with \`projectPath: "${shownName(root)}"\`.`,
    reason: `codegraph_explore answers from the index of ${shownName(served)}, the checkout its MCP server was started in, not of ${shownName(root)}, the checkout this agent works in.`,
  };
};

/**
 * The build of the index of a checkout without one, as the codegraph Policy found it.
 */
export interface PendingBuild {
  /**
   * Says that the index is being built, or that the last build failed and how to build it by hand.
   */
  readonly context: string;
  /**
   * Whether the last build failed.
   */
  readonly failed: boolean;
}

/**
 * The refusal of a call of `codegraph_explore` for the checkout at `root` while it has
 * no index, with the `pending` build's context: wait for a build that runs; build it
 * by hand, with `exec` running the project's programs, where the last build failed.
 */
export const unindexedRefusal = (root: string, pending: PendingBuild, exec: string): ExploreRefusal => {
  return {
    fix: pending.failed ? `Build the index by hand with \`${exec} codegraph init --yes\` in ${shownName(root)}, then ${askAgain(root)}.` : `Search the code without CodeGraph until the build ends, then ${askAgain(root)}.`,
    reason: pending.context,
  };
};

/**
 * The refusal of a call of `codegraph_explore` for the checkout at `root`, which has no index, when its check could not
 * finish, for the given reason: letting it through would read another checkout's index.
 */
export const uncheckedRefusal = (root: string, reason: string): ExploreRefusal => {
  return {
    fix: `Run \`codegraph init --yes\` in ${shownName(root)} with the project's program runner (\`npx\`, \`pnpm exec\` or \`bunx\`), then ${askAgain(root)}.`,
    reason: `CodeGraph could not check its index of ${shownName(root)} (${reason}) and cannot tell that it has one, so codegraph_explore would answer from another checkout's index.`,
  };
};

/**
 * The refusal of a call of `codegraph_explore` for the checkout at `root`, which has no `codegraph` at `bin` to build
 * its own index with; `install` and `exec` are the project's install command and program runner.
 */
export const uninstalledRefusal = (root: string, bin: string, manager: { readonly exec: string; readonly install: string }): ExploreRefusal => {
  return {
    fix: `Run \`${manager.install}\` in ${shownName(root)}, then \`${manager.exec} codegraph init --yes\` there.`,
    reason: `${shownName(root)} has no ${bin} to build its own CodeGraph index with, so codegraph_explore would answer from another checkout's index.`,
  };
};
