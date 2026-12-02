/**
 * What the landing page shows harness-kit do: the command the agent tries, under the quick start's configuration, and
 * the lines the hook answers with, word for word as the introduction quotes them (whose quote the message suite checks
 * against the hook's real answer).
 */
export const LANDING_DEMO = {
  command: 'kubectl delete pod web-1',
  reply: ['`kubectl delete pod web-1` is refused: `delete` is on the deny list of the kubectl command table.', 'Fix: Do not run it; if it is needed, ask the developer to run it by hand.'],
} as const satisfies {
  readonly command: string;
  readonly reply: readonly string[];
};
