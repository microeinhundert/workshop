/**
 * A file a command or a tool would change: its absolute path, how it is
 * changed (`a > redirection`, `cp`), and whether it is removed or moved away.
 */
export interface FileWrite {
  readonly form: string;
  readonly path: string;
  readonly removal: boolean;
}
