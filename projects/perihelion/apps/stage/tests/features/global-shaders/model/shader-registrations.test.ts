import { describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';

import { ShaderSourcesUnusable } from '#src/features/global-shaders/model/global-shader-failures.ts';
import { requireRegisteredShaders } from '#src/features/global-shaders/model/shader-registrations.ts';

/**
 * A C++ source that registers two shaders, one on a line and one over several.
 */
const SMOKE = 'IMPLEMENT_GLOBAL_SHADER(FSmokeFillCS, "/Project/Perihelion/SmokeFill.usf", "FillCS", SF_Compute);\nIMPLEMENT_GLOBAL_SHADER(\n\tFSmokeSeeCS,\n\t"/Project/Perihelion/SmokeSee.usf",\n\t"SeeCS",\n\tSF_Compute);\n';

describe('The registered global shaders', () => {
  it('are the types to compile, registered on one line or over several, where every .usf belongs to one', () => {
    assertSuccess(requireRegisteredShaders(['int32 Bars = 8;\n', SMOKE], ['SmokeFill.usf', 'SmokeSee.usf', 'Stage.ush']), ['FSmokeFillCS', 'FSmokeSeeCS']);
  });

  it('are refused where there is none', () => {
    assertFailure(
      requireRegisteredShaders(['int32 Bars = 8;\n'], []),
      ShaderSourcesUnusable.make({
        message: 'No C++ source in Source/ registers a global shader with IMPLEMENT_GLOBAL_SHADER.',
      }),
    );
  });

  it('are refused where a .usf belongs to none, which no run would compile', () => {
    assertFailure(
      requireRegisteredShaders([SMOKE], ['Lost.usf', 'SmokeFill.usf', 'SmokeSee.usf']),
      ShaderSourcesUnusable.make({
        message: 'No C++ source registers Lost.usf of Shaders/ with IMPLEMENT_GLOBAL_SHADER, so the engine never compiles it: register it, or make it a .ush that others include.',
      }),
    );
  });
});
