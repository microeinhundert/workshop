/**
 * An image as base64 text with its MIME type, as a tool result or a stored preview carries it.
 */
interface EncodedImage {
  readonly data: string;
  readonly mime: string;
}

/**
 * The `data:` URL that draws an image in an `img` element without a request: the widget's frame has no URL of the
 * Studio's own to load a picture from.
 */
export const dataUrl = ({ data, mime }: EncodedImage) => {
  return `data:${mime};base64,${data}`;
};
