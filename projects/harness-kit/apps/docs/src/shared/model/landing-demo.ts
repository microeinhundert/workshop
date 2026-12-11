/**
 * What the landing page shows harness-kit do: the editing-tool call the agent tries, under the quick start's
 * configuration, and the lines the hook answers with, word for word as the introduction quotes them (whose quote the
 * message suite checks against the hook's real answer).
 */
export const LANDING_DEMO = {
  call: 'Edit docs/generated/users.md',
  reply: [
    'the Edit tool would write /work/repository/docs/generated/users.md, inside the generated mirror docs/generated/, which is generated from its source and never edited by hand.',
    'Fix: Edit the record at its source instead: the header of each file in docs/generated/ names it in its `source:` line.',
  ],
} as const satisfies {
  readonly call: string;
  readonly reply: readonly string[];
};
