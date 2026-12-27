import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { consoleProblem, errorProblem, reportedProblems, requestProblem, responseProblem } from '#src/features/page-checks/model/page-problems.ts';

describe('page problems', () => {
  it('report an error the page threw', () => {
    assert.strictEqual(errorProblem('boom'), 'page error: boom');
  });

  it('report a console error, but not other console messages or the failed resources a response already reports', () => {
    assert.deepStrictEqual(consoleProblem('error', 'broken'), Option.some('console error: broken'));
    assert.deepStrictEqual(consoleProblem('warning', 'deprecated'), Option.none());
    assert.deepStrictEqual(consoleProblem('error', 'Failed to load resource: the server responded with a status of 404'), Option.none());
  });

  it('report a request without a response, but not one the page gave up itself', () => {
    assert.deepStrictEqual(requestProblem('net::ERR_CONNECTION_REFUSED', 'GET', 'http://localhost/api'), Option.some('request failed (net::ERR_CONNECTION_REFUSED): GET http://localhost/api'));
    assert.deepStrictEqual(requestProblem('net::ERR_ABORTED', 'GET', 'http://localhost/api'), Option.none());
  });

  it('report a 4xx or 5xx response, but not a redirect', () => {
    assert.deepStrictEqual(responseProblem(404, 'GET', 'http://localhost/missing.png'), Option.some('404 response: GET http://localhost/missing.png'));
    assert.deepStrictEqual(responseProblem(503, 'POST', 'http://localhost/api'), Option.some('503 response: POST http://localhost/api'));
    assert.deepStrictEqual(responseProblem(302, 'GET', 'http://localhost/'), Option.none());
  });

  it('leave out the problems that contain an ignored text', () => {
    const problems = ['404 response: GET http://localhost/favicon.ico', 'page error: boom', 'console error: third-party widget failed'];

    assert.deepStrictEqual(reportedProblems(problems, ['favicon.ico', 'third-party']), ['page error: boom']);
    assert.deepStrictEqual(reportedProblems(problems, []), problems);
  });
});
