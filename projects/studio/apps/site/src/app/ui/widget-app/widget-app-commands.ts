import { Effect, Option } from 'effect';

import { siteLink } from '#src/features/results/model/result-card-link.ts';
import type { McpAppsBridgePort } from '#src/shared/client/mcp-apps/mcp-apps-bridge-port.ts';

/**
 * Asks the MCP Apps host to open a URL in the user's browser, refusing any URL that is not an https URL on the origin
 * the widget was served with, without userinfo (`siteLink`) and asking for its parsed `href`: the one place the widget opens a link.
 */
export const openSiteLink = (bridge: McpAppsBridgePort, origin: string, url: string) => {
  return Option.match(siteLink(origin, url), {
    onNone: () => {
      return Effect.void;
    },
    onSome: bridge.openLink,
  });
};
