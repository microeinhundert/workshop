import { Array } from 'effect';

import { findingsOf } from '#src/features/comments/model/comment-findings.ts';
import { sourceOf } from '#src/features/comments/model/source-text.ts';

/**
 * What the check finds in a file's text, each as `<line> <rule>: <message>`.
 */
export const reports = (file: string, text: string) => {
  return Array.map(findingsOf(sourceOf(file, text)), ({ line, message, rule }) => {
    return `${line} ${rule}: ${message}`;
  });
};

/**
 * What the check finds in a file's text, each as `<line> <rule>`.
 */
export const reportedRules = (file: string, text: string) => {
  return Array.map(findingsOf(sourceOf(file, text)), ({ line, rule }) => {
    return `${line} ${rule}`;
  });
};
