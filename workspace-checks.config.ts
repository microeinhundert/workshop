/**
 * The repository's workspace-checks configuration: the Checks the root runs over the whole repository.
 */
export default {
  checks: [
    {
      id: 'mcp-parity',
      use: 'mcp-parity',
    },
    {
      id: 'vite-plus-pins',
      use: 'vite-plus-pins',
    },
  ],
};
