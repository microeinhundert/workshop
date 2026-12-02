import { Array } from 'effect';

/**
 * The tools that edit one file, named by `file_path` or `notebook_path`: the one list every Policy reads
 * (`harness-kit/no-editing-tools-copy`, the rule of `tooling/lint/`, refuses a copy in source).
 */
export const EDITING_TOOLS = ['Edit', 'MultiEdit', 'NotebookEdit', 'Write'];

/**
 * The editing tools that change a text file, named by `file_path`: every one but `NotebookEdit`, which edits the cells
 * of a notebook.
 */
export const TEXT_EDITING_TOOLS = Array.filter(EDITING_TOOLS, (tool) => {
  return tool !== 'NotebookEdit';
});
