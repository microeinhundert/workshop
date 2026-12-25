/**
 * What a tool advises on a Node.js too old for it (26 is the oldest it runs on). The tool's bin
 * (`src/app/supported-environment.ts`) and the kit launcher (`src/app/kit-launcher.mjs`), which can import nothing of
 * the foundation, each write it themselves, so the tests of both read it here.
 */
export const NODE_ADVICE = 'To fix it, quit the app that ran this command and open it again, or start the app or the command from a shell whose `node -v` says 26 or newer.';
