/**
 * What the landing page shows harness-kit do: the command the agent tries, under the quick start's configuration, and
 * the lines the hook answers with, word for word as the introduction quotes them (whose quote the message suite checks
 * against the hook's real answer).
 */
export const LANDING_DEMO = {
  command: 'touch db/migrate/20250230120000_add_orders.rb',
  reply: ['The new file /work/repository/db/migrate/20250230120000_add_orders.rb carries 20250230120000, which is no UTC time in the form %Y%m%d%H%M%S.', 'Fix: Generate it with bin/rails generate migration <name>.'],
} as const satisfies {
  readonly command: string;
  readonly reply: readonly string[];
};
