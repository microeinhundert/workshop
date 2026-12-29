import { agentFile } from '#src/shared/lib/docs-llms.ts';

/**
 * What the route reads of its URL: the path below the Markdown route, `docs/guides/testing.md`.
 */
interface PageMarkdownArgs {
  readonly params: {
    readonly [key: string]: string | undefined;
  };
}

/**
 * The Markdown of one docs page, for agents and the page's "Copy Markdown"
 * button, prerendered to a static file; a path that names no file for agents answers 404.
 */
export const loader = ({ params }: PageMarkdownArgs): Promise<Response> => {
  return agentFile(`/${params['*'] ?? ''}`);
};
