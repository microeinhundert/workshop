#pragma once

#include "Misc/Optional.h"

#include "ScreenUse.h"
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
		 * How it shows: now, then at each picture before that its echo lays over it, where it has changed.
		 */
		TArray<ScreenText::FStageDrawingLook> Looks;

		/**
		 * What the layer changes on each of its parts, look by look, empty where it changes none.
		 */
		TArray<ScreenText::FStageDrawingChange> Changes;

		/**
		 * What fades as one, look by look, empty where the layer fades no
		 * element of several parts: such elements and the SVG's own groups.
		 */
		TArray<ScreenText::FStageDrawingGroup> Fades;

		/**
		 * What masks it, a layer with an SVG that only its cover is read of;
		 * none where nothing does, or where the mask is at none of its strength.
		 */
		TArray<FScreenLayerDrawing> Mask;
	};

	/**
	 * How a picture is torn into strips that have jumped out of their places (`StageOpeningTurns.ush`).
	 */
	struct FScreenTear
	{
		/**
		 * The share of the strips that have, 0 to 1.
		 */
		float Torn = 0.0f;

		/**
		 * Which step of the glitch it is, each of which deals the strips anew.
		 */
		int32 Step = 0;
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
		 * The share of its light it shows, over black.
		 */
		float Level = 1.0f;

		/**
		 * How it comes in over the pictures before it, one of `StageScreenTypes.ush`'s ways.
		 */
		int32 Crossing = ScreenText::StageCrossingCut;

		/**
		 * How far it has come in, 0 to 1: at 1 nothing of the pictures before it is
		 * left on its faces, unless it is one that adds its light to theirs.
		 */
		float Crossed = 1.0f;

		/**
		 * How it is torn.
		 */
		FScreenTear Tear;

		/**
		 * The panels it is for, by their places in `ScreenPanels::All()`: every panel where it
		 * names none. Of one of the show's own pictures that no face has been chosen for yet, as all below.
		 */
		TArray<int32> Panels;

		/**
		 * Whether each of its faces is its whole frame, and no window onto the canvas.
		 */
		bool bIsFramedByPanel = false;

		/**
		 * How many cycles each of its panels runs ahead of the one before it, so
		 * that panels that share its layers show another moment of them each.
		 */
		float Apart = 0.0f;

		/**
		 * How it is laid on panels where a command could have laid it, which says all
		 * that the fields above it do; its layers are not in it. None for a picture of the other kind.
		 */
		TOptional<FScreenUse> Laid;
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
