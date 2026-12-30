#pragma once

#include "ScreenContent.h"
#include "ShowFrame.h"

/**
 * What the opening puts on the screens (`projects/perihelion/docs/design-sheet.md`, decision 26): the perihelion the
 * stage is named after, one event on one canvas that every LED face is a window onto. A point of light beats in the
 * dark, the hall falls toward it, a dark world passes over the audience and moves before the star; the corona stands
 * round it, the name comes up inside its ring, and after a beat of black the star breaks free. Where everything stands
 * is `Eclipse`'s; every picture hangs on the opening's beat alone.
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
		 * Whether that plane is laid out for the floor's eye, as the pictures of the eclipse are.
		 */
		bool bIsFromFloor = false;
	};

	/**
	 * The pictures at a beat of the opening (`FScreenState::OpeningBeat`) and of the show while it
	 * rings on, each on panels of its own, which no two of them share. None in the dark before the hit.
	 */
	TArray<FPicture> PicturesAt(const FScreenState& Screens, double Beat);

	/**
	 * The layers at a beat of the opening (`FScreenState::OpeningBeat`) and of the show while it rings on, the lowest
	 * first, on every face but the LED wall. None in the dark before the hit.
	 */
	TArray<FScreenLayer> LayersAt(const FScreenState& Screens, double Beat);

	/**
	 * The layers on the LED wall at such a beat: the same with the name before them.
	 */
	TArray<FScreenLayer> WallAt(const FScreenState& Screens, double Beat);

	/**
	 * How far from the star the screens show anything at a beat of the show,
	 * in half the LED wall's height: as far as the front of the hit has come.
	 */
	double LitTo(const FScreenState& Screens, double Beat);

	/**
	 * How much of the opening's picture stands over the show's own at a beat, 0 to 1:
	 * all of it until the freed star has filled the hall, none once it has rung out.
	 */
	double RemainingAt(double Beat);
}
