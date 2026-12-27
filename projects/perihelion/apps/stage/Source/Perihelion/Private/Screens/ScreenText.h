#pragma once

#include "Stage/HlslNames.h"

/**
 * What the shaders are handed to draw the screens' content with, as their own text has it.
 */
namespace Perihelion::ScreenText
{
	using namespace HlslNames;

#include "StageGeneratorNumbers.ush"
#include "StageScreenTypes.ush"

	static_assert(sizeof(FStageScreenLayer) % 16 == 0 && sizeof(FStageFaceMap) % 16 == 0, "A shader reads these structs from buffers in whole 16 bytes.");
}
