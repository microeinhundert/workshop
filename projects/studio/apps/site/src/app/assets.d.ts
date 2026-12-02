declare module 'studio:assets' {
  export const assetVersion: string;
  export const browserFiles: Record<string, string>;
  export const browserHydrate: string;
  export const stylesheet: string;
  export const widgetScript: string;
  export const widgetStylesheet: string;
}
