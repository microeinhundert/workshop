/**
 * The eight bytes every PNG file starts with.
 */
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * A big-endian unsigned 32-bit number as four bytes.
 */
const uint32Be = (value: number) => {
  return [Math.floor(value / 0x1_00_00_00) % 0x1_00, Math.floor(value / 0x1_00_00) % 0x1_00, Math.floor(value / 0x1_00) % 0x1_00, value % 0x1_00];
};

/**
 * The header of a PNG image of the given size: its signature and `IHDR` chunk, which is all the checks read.
 */
export const pngBytes = (width: number, height: number) => {
  return new Uint8Array([...PNG_SIGNATURE, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, ...uint32Be(width), ...uint32Be(height)]);
};

/**
 * An SVG image with a declared width and height.
 */
export const svgBytes = (width: number, height: number) => {
  return new TextEncoder().encode(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"></svg>`);
};
