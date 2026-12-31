/**
 * The ends of a range, the upper `any` where there is none.
 */
interface Range {
  readonly highest: number | string;
  readonly lowest: number | string;
}

/**
 * What a line says of a value, the same for what the C++ takes and for what the Schema of a document says.
 */
export const LineOf = {
  list: ({ highest, lowest }: Range) => {
    return `a list of ${lowest} to ${highest}`;
  },
  number: ({ highest, lowest }: Range) => {
    return `a number from ${lowest} to ${highest}`;
  },
  switch: 'a yes or no',
  text: (pattern: string) => {
    return `a text ${pattern}`;
  },
  whole: ({ highest, lowest }: Range) => {
    return `a whole number from ${lowest} to ${highest}`;
  },
  words: (words: string) => {
    return `one of ${words}`;
  },
  written: ({ highest, lowest }: Range) => {
    return `a text of ${lowest} to ${highest} characters`;
  },
};
