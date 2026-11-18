declare module 'studio:assets' {
  export const assetVersion: string;
  export const browserBoot: string;
  export const browserChunks: Record<string, string>;
  export const browserScript: string;
  export const styles: Record<'connection' | 'gallery' | 'group' | 'result' | 'shared', string>;
}
