/**
 * One keyboard shortcut of the lightbox: the keys as a person reads them on the cap, and what they do.
 */
export interface SnapshotShortcut {
  readonly action: string;
  readonly keys: string;
}

/**
 * The shortcuts the lightbox listens for, which it lists in its panel; the gallery's focused tile listens for F and R too. They are off while a text field has focus, and the
 * zoom keys act on the focused preview.
 */
export const SNAPSHOT_SHORTCUTS: readonly SnapshotShortcut[] = [
  {
    action: 'Previous snapshot',
    keys: '←',
  },
  {
    action: 'Next snapshot',
    keys: '→',
  },
  {
    action: 'Favorite, or take the favorite back',
    keys: 'F',
  },
  {
    action: 'Reject, with a toast to undo it',
    keys: 'R',
  },
  {
    action: 'Copy the snapshot ID',
    keys: 'C',
  },
  {
    action: 'Download the original',
    keys: 'D',
  },
  {
    action: 'Close',
    keys: 'Esc',
  },
  {
    action: 'Zoom in, out and back (preview focused)',
    keys: '+ - 0',
  },
];
