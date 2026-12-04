import { Array, pipe, RegExp, String } from 'effect';

/**
 * The character of a tool matcher that stands for any run of characters, none included.
 */
const WILDCARD = '*';

/**
 * The regular expression source of a tool matcher: every `*` anywhere in it stands for any run of characters, and every
 * other character for itself. It is the pattern of Claude Code's hook `matcher` and, anchored, the test of a tool name.
 */
export const toolMatcherPattern = (matcher: string) => {
  return pipe(matcher, String.split(WILDCARD), Array.map(RegExp.escape), Array.join('.*'));
};

/**
 * Whether a tool matcher names the given tool: exactly, or with each `*` standing for any run of characters (`mcp__*`,
 * `mcp__*__createIssue`, `*__createIssue`).
 */
export const namesTool = (toolName: string) => {
  return (matcher: string) => {
    if (!pipe(matcher, String.includes(WILDCARD))) {
      return matcher === toolName;
    }

    return new RegExp.RegExp(`^${toolMatcherPattern(matcher)}$`, 'u').test(toolName);
  };
};
