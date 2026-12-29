/**
 * Who gets a report: what stands above {@link REPORTS_HOLD}, in every state the same words.
 */
export const REPORTS_GO_TO = 'Reports tell Sentry, an error service:';

/**
 * What a report holds, in every state the same four facts, each in two lines, so that they
 * stand evenly beside each other. They speak for the Launcher and the Stage together: only
 * the Stage tells of the Mac. The guide on reports says it for each of them.
 */
export const REPORTS_HOLD: readonly (readonly [string, string])[] = [
  ['What went wrong and', 'where in the code'],
  ['What came', 'before it'],
  ['How long', 'things took'],
  ['Your Mac’s chip, memory', 'and macOS version'],
];
