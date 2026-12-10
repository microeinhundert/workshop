import { Context } from 'effect';

/**
 * The built browser bundle: the content-hashed shared chunks and stylesheet by file name, the script that hydrates the
 * pages Effect UI renders, the stylesheet's file name, the deployed version that versioned script URLs must name and
 * the widget's script and stylesheet as text, which the MCP server inlines into its widget resource instead of serving.
 */
export interface FrontendAssets {
  readonly files: {
    readonly [key: string]: string;
  };
  readonly hydrate: string;
  readonly stylesheet: string;
  readonly version: string;
  readonly widget: {
    readonly script: string;
    readonly stylesheet: string;
  };
}

/**
 * The browser bundle this deployment serves, which the asset routes answer from and every page's document links to.
 */
export class BrowserAssets extends Context.Service<BrowserAssets, FrontendAssets>()('@microeinhundert/studio-site/app/http/frontend-assets/BrowserAssets') {}
