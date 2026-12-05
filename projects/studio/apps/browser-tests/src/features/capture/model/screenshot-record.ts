import { Array, Option, pipe, String } from 'effect';

/**
 * What `capture` records beside a screenshot as `<page>.<width>.txt`: the text the page showed, and the seal that ties
 * that text to the screenshot it was captured with, the hexadecimal SHA-256 of the screenshot's bytes and the text.
 */
export interface ScreenshotRecord {
  readonly seal: string;
  readonly text: string;
}

/**
 * A record's file: `sha256:<seal>` on the first line, the text after it.
 */
const RECORD_PATTERN = /^sha256:([0-9a-f]{64})\n([\s\S]*)$/u;

/**
 * The content of a record's file.
 */
export const writeRecord = ({ seal, text }: ScreenshotRecord) => {
  return `sha256:${seal}\n${text}`;
};

/**
 * The record a file's content holds, none when it holds no seal on its first line.
 */
export const readRecord = (content: string): Option.Option<ScreenshotRecord> => {
  return pipe(
    content,
    String.match(RECORD_PATTERN),
    Option.flatMap((found) => {
      return Option.all({
        seal: Array.get(found, 1),
        text: Array.get(found, 2),
      });
    }),
  );
};
