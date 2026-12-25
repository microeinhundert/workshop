#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * The virtual folder the runtime module maps the project's `Shaders/` folder to: a material's custom expression
	 * includes the stage's HLSL as `/Project/Perihelion/<File>.ush`.
	 */
	inline constexpr const TCHAR* ShaderDirectory = TEXT("/Project/Perihelion");
}
