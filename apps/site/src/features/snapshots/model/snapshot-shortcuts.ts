/**
 * One keyboard shortcut of the lightbox: the keys as a person reads them on the cap, and what they do.
 */
export interface SnapshotShortcut {
  readonly action: string;
  readonly keys: string;
}

/**
 * The shortcuts the lightbox listens for, which it lists in its panel. They are off while a text field has focus, and the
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
