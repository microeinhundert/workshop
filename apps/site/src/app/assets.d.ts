declare module 'studio:assets' {
  export const assetVersion: string;
  export const browserBoot: string;
  export const browserFiles: Record<string, string>;
  export const browserHydrate: string;
  export const browserScript: string;
  export const stylesheet: string;
}
