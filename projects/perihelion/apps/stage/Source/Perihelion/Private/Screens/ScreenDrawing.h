#pragma once

#include "Screens/ScreenHeldFace.h"
#include "Screens/ScreenText.h"
#include "Svg/SvgText.h"

namespace Perihelion
{
	struct FSvgDrawing;

	/**
	 * A layer at one moment, with the SVG it shows where its generator is `StageGeneratorDrawing`.
	 */
	struct FScreenLayerDrawing : ScreenText::FStageScreenLayer
	{
		/**
		 * The SVG, which every layer and moment that shows it shares.
		 */
		TSharedPtr<const FSvgDrawing> Drawing;

		/**
		 * How it shows.
		 */
		ScreenText::FStageDrawingLook Look{};

		/**
		 * What the layer changes on each of its parts, empty where it changes none.
		 */
		TArray<ScreenText::FStageDrawingChange> Changes;

		/**
		 * Where the layer was at the pictures its echo lays over it, empty where it stood still.
		 */
		TArray<ScreenText::FStageDrawingEarlier> Earlier;
	};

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
		TArray<FScreenLayerDrawing> Layers;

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
