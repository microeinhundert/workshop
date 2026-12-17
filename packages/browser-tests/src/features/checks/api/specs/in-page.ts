/**
 * Waits, inside the page, until what a screenshot shows has settled: the web fonts are loaded and every image, lazy
 * ones included, is decoded or has failed. Playwright sends the function to the page as its source text, so it uses the
 * page's own APIs and nothing of the module.
 */
export const settlePage = async () => {
  await document.fonts.ready;

  const images = globalThis.Array.from(document.images);

  for (const image of images) {
    image.loading = 'eager';
  }

  await Promise.allSettled(
    images.map((image) => {
      return image.decode();
    }),
  );
};
