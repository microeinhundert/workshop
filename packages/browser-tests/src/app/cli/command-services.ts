import { AnswerRecord } from '@microeinhundert/effect-kit';
import { Layer } from 'effect';

import { Claude } from '#src/features/claude/api/claude.ts';
import { PullRequestComments } from '#src/features/pull-request/api/github-pull-request-comments.ts';
import { PullRequests } from '#src/features/pull-request/api/github-pull-requests.ts';
import { CaseSpecs } from '#src/features/run/api/spec-run.ts';

/**
 * What the commands use besides the platform: Claude, the pull requests and their comments
 * through `gh`, Playwright for the specs of `run`, and the record of whether a command answered.
 * They need the platform's files, processes and paths, and an HTTP client for the Anthropic API.
 */
export const commandServices = Layer.mergeAll(AnswerRecord.layer, CaseSpecs.layerNoDeps, Claude.layerNoDeps, PullRequestComments.layerNoDeps, PullRequests.layerNoDeps);
