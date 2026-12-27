#pragma once

#include "Screens/ScreenHeldFace.h"
#include "Screens/ScreenText.h"

namespace Perihelion
{
	/**
	 * One picture on some of the LED faces at one moment, as the shaders draw it.
	 */
	struct FScreenUseDrawing
	{
		/**
		 * How each face it covers shows it.
		 */
		TArray<ScreenText::FStageFaceMap> Faces;

		/**
		 * Its layers, the lowest first.
		 */
		TArray<ScreenText::FStageScreenLayer> Layers;

		/**
		 * How it comes in over the pictures before it, one of `StageScreenTypes.ush`'s ways.
		 */
		int32 Crossing = ScreenText::StageCrossingCut;

		/**
		 * How far it has come in, 0 to 1: at 1 nothing of the pictures before it is left on its faces.
		 */
		float Crossed = 1.0f;
	};

	/**
	 * What every LED face shows at one moment.
	 */
	struct FScreenDrawing
	{
		/**
		 * The pictures, each over the ones before it where they cover the same face.
		 */
		TArray<FScreenUseDrawing> Uses;

		/**
		 * The faces that are held to a share of their light.
		 */
		TArray<FScreenHeldFace> Held;
	};
}
