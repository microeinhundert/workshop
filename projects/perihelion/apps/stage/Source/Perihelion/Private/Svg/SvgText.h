#pragma once

#include "Stage/HlslNames.h"

/**
 * What the shaders are handed to draw an SVG with, as their own text has it.
 */
namespace Perihelion::ScreenText
{
	using namespace HlslNames;

// The numbers of the text are HLSL's floats, which C++ reads as doubles.
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wimplicit-float-conversion"
#include "StageDrawingTypes.ush"
#pragma clang diagnostic pop

	static_assert(sizeof(FStageDrawing) % 16 == 0 && sizeof(FStageDrawingCell) % 16 == 0 && sizeof(FStageDrawingEntry) % 16 == 0 && sizeof(FStageDrawingSegment) % 16 == 0 && sizeof(FStageDrawingPart) % 16 == 0 && sizeof(FStageDrawingStop) % 16 == 0 &&
					  sizeof(FStageDrawingGroup) % 16 == 0 && sizeof(FStageDrawingFieldTexel) % 16 == 0 && sizeof(FStageDrawingChange) % 16 == 0 && sizeof(FStageDrawingLook) % 16 == 0 && sizeof(FStageDrawingEarlier) % 16 == 0,
		"A shader reads these structs from buffers in whole 16 bytes.");
}
