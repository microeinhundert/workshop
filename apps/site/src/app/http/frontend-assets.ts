/**
 * The built browser bundle: the boot and Studio scripts, the content-hashed shared chunks and stylesheet by file
 * name, the script that hydrates the pages Effect UI renders, the stylesheet's file name and the deployed version that
 * versioned script URLs must name.
 */
export interface FrontendAssets {
  readonly boot: string;
  readonly files: Record<string, string>;
  readonly hydrate: string;
  readonly script: string;
  readonly stylesheet: string;
  readonly version: string;
}
