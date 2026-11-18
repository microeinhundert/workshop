declare module 'studio:assets' {
  export const browserScript: string;
  export const browserBoot: string;
  export const browserChunks: Record<string, string>;
  export const assetVersion: string;
  export const styles: Record<
    'shared' | 'gallery' | 'group' | 'connection' | 'result',
    string
  >;
}
