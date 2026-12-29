import { groupValues } from '@microeinhundert/docs/generators';
import { Array, Function, Option, pipe, String } from 'effect';

/**
 * A block of tabs that shows one request in its forms, and everything after it up to the next block.
 */
const TABS = /<Tabs groupId="call" items=\{\[(?<items>[^\]]*)\]\} persist>(?<body>[\s\S]*?)<\/Tabs>/gu;

/**
 * One tab of a block: its name and what it holds.
 */
const TAB = /<Tab value="(?<value>[^"]+)">(?<body>[\s\S]*?)<\/Tab>/gu;

/**
 * An example a tab includes, by its file below `examples/`.
 */
const INCLUDED = /<include[^>]*>(?:\.\.\/)+examples\/(?<file>[^<]+)<\/include>/gu;

/**
 * A command line of `unreal:remote` as a page writes it, on a line of its own: npm's own words, then the command and
 * its flags, up to a pipe into another program, which is left off.
 */
const REMOTE_LINE = /^npm run (?:--silent )?unreal:remote (?:--workspace=\S+ )?-- (?<words>[^|\n]+)(?:\|.*)?$/gmu;

/**
 * A part of a shell word: a text in single or double quotes, whose quotes the shell takes off, or one without quotes.
 */
const WORD_PART = /'(?<single>[^']*)'|"(?<double>[^"]*)"|(?<plain>[^\s'"]+)/gu;

/**
 * A word of a command line as a shell cuts it: its parts, quoted or not, with nothing between them.
 */
const SHELL_WORD = /(?<word>(?:'[^']*'|"[^"]*"|[^\s'"])+)/gu;

/**
 * A file a page tells the reader to save in the stage's folder, by the title of its code block, with its text: the
 * block's lines, without the line break before the fence that closes it.
 */
const STAGE_FILE = /```\w+ title="projects\/perihelion\/apps\/stage\/(?<name>[^"]+)"\n(?<text>[\s\S]*?)\n```/gu;

/**
 * A request in the forms a page shows it in: the tabs it has, the JSON file and the client program they include, and
 * the command lines of its shell tab.
 */
export interface ExampleTabs {
  readonly client: Option.Option<string>;
  readonly commandLines: readonly (readonly string[])[];
  readonly items: readonly string[];
  readonly json: Option.Option<string>;
  readonly page: string;
}

/**
 * The words of a command line as a shell hands them to the program, each word's quotes taken off.
 */
const shellWords = (line: string): readonly string[] => {
  return Array.map(groupValues(line, SHELL_WORD, 'word'), (word) => {
    return pipe(
      word,
      String.matchAll(WORD_PART),
      Array.fromIterable,
      Array.map(({ groups }) => {
        return groups?.single ?? groups?.double ?? groups?.plain ?? '';
      }),
      Array.join(''),
    );
  });
};

/**
 * The command lines of `unreal:remote` a text holds, each as the words that follow `--`.
 */
export const commandLinesIn = (text: string): readonly (readonly string[])[] => {
  return Array.map(groupValues(text, REMOTE_LINE, 'words'), shellWords);
};

/**
 * The text of each tab of a block, by its name.
 */
const tabsOf = (body: string) => {
  return pipe(
    body,
    String.matchAll(TAB),
    Array.fromIterable,
    Array.map(({ groups }) => {
      return {
        body: groups?.body ?? '',
        value: groups?.value ?? '',
      };
    }),
  );
};

/**
 * The text of the tab of a block with the given name, none where the block has no such tab.
 */
const tabText = (body: string, value: string) => {
  return pipe(
    tabsOf(body),
    Array.findFirst((tab) => {
      return tab.value === value;
    }),
    Option.map((tab) => {
      return tab.body;
    }),
  );
};

/**
 * The file below `examples/` that a tab includes first.
 */
const includedIn = (text: string) => {
  return Array.head(groupValues(text, INCLUDED, 'file'));
};

/**
 * Every block of tabs a page shows a request in.
 */
export const exampleTabsOf = (page: string, text: string): readonly ExampleTabs[] => {
  return pipe(
    text,
    String.matchAll(TABS),
    Array.fromIterable,
    Array.map(({ groups }): ExampleTabs => {
      const body = groups?.body ?? '';

      return {
        client: Option.flatMap(tabText(body, 'Client'), includedIn),
        commandLines: Option.match(tabText(body, 'Shell'), {
          onNone: Function.constant([]),
          onSome: commandLinesIn,
        }),
        items: groupValues(groups?.items ?? '', /'(?<item>[^']+)'/gu, 'item'),
        json: Option.flatMap(tabText(body, 'JSON'), includedIn),
        page,
      };
    }),
  );
};

/**
 * The text of a page outside its blocks of tabs.
 */
export const outsideTabs = (text: string) => {
  return pipe(text, String.replaceAll(TABS, ''));
};

/**
 * Every example a text includes, by its file below `examples/`.
 */
export const includedExamples = (text: string) => {
  return groupValues(text, INCLUDED, 'file');
};

/**
 * A file a page has the reader save in the stage's folder: its name there and its text.
 */
export interface StageFile {
  readonly name: string;
  readonly text: string;
}

/**
 * Every file a page has the reader save in the stage's folder, as its code block holds it.
 */
export const stageFilesIn = (text: string): readonly StageFile[] => {
  return pipe(
    text,
    String.matchAll(STAGE_FILE),
    Array.fromIterable,
    Array.map(({ groups }): StageFile => {
      return {
        name: groups?.name ?? '',
        text: groups?.text ?? '',
      };
    }),
  );
};
