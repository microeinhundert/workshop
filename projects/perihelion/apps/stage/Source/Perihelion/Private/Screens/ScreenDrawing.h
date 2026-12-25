#pragma once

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
		 * The layers it crosses into; none where it crosses into nothing.
		 */
		TArray<ScreenText::FStageScreenLayer> NextLayers;

		/**
		 * How it crosses, one of `StageScreenTypes.ush`'s ways.
		 */
		int32 Crossing = 0;

		/**
		 * How far it has crossed, 0 to 1.
		 */
		float Crossed = 0.0f;
	};

	/**
	 * What every LED face shows at one moment.
	 */
	struct FScreenDrawing
	{
		/**
		 * The pictures, later ones in place of earlier ones where they cover the same face.
		 */
		TArray<FScreenUseDrawing> Uses;

		/**
		 * The share of the light that is let through, 0 to 1.
		 */
		float Held = 1.0f;
	};
}
