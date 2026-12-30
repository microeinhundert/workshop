#pragma once

#include "ScreenContent.h"
#include "ShowFrame.h"

#include "Screens/ScreenDrawing.h"

/**
 * What the opening puts on the screens (`projects/perihelion/docs/design-sheet/opening.md`): the
 * perihelion the stage is named after, in six shots. The edge of the star, which catches fire and becomes its
 * skin, close by; the whole sun the skin breaks into, and the Earth that crosses it; the ring that is left, the
 * artist's name on it, and after a beat of black the hit. Every picture hangs on the opening's beat alone.
 */
namespace Perihelion::OpeningPictures
{
	/**
	 * One of the opening's pictures, on some of the LED panels.
	 */
	struct FPicture
	{
		/**
		 * Its layers, the lowest first.
		 */
		TArray<FScreenLayer> Layers;

		/**
		 * The panels that show it, by their places in `ScreenPanels::All()`.
		 */
		TArray<int32> Panels;

		/**
		 * Whether each panel is its whole frame: a close-up in the panel's own coordinates,
		 * whose unit is half its height. Else every panel is a window onto one picture plane.
		 */
		bool bIsFramedByPanel = false;

		/**
		 * How many seconds each of its panels runs ahead of the one before it, so that each shows a part of its own.
		 */
		double Apart = 0.0;

		/**
		 * The beat its layers are drawn at, where that is not the opening's own: as it hangs still or moves slowly.
		 */
		TOptional<double> Beat;

		/**
		 * How it comes in over the pictures before it on the same panels, one of `StageScreenTypes.ush`'s ways.
		 */
		int32 Crossing = ScreenText::StageCrossingCut;

		/**
		 * How far it has come in, 0 to 1.
		 */
		double Crossed = 1.0;

		/**
		 * How it is torn.
		 */
		FScreenTear Tear;
	};

	/**
	 * The pictures at a beat of the opening (`FScreenState::OpeningBeat`) and of the show while it rings on, the
	 * lowest first: two share a panel only while one shot becomes the next. None in the dark before the hit.
	 */
	TArray<FPicture> PicturesAt(const FScreenState& Screens, double Beat);

	/**
	 * How much of the opening's picture stands over the show's own at a beat, 0 to 1:
	 * all of it until the hit has filled the hall with fire, none once it has rung out.
	 */
	double RemainingAt(double Beat);
}
