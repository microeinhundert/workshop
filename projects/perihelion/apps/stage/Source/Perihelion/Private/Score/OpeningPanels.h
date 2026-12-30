#pragma once

#include "CoreMinimal.h"

#include "Score.h"

namespace Perihelion
{
	struct FScreenPanel;
}

/**
 * How the opening reaches the LED panels one after another: each by its rank from the middle of the stage.
 */
namespace Perihelion::Opening
{
	/**
	 * A panel's rank (`projects/perihelion/docs/design-sheet/opening.md`): 0 for the LED wall and the booth,
	 * 1 to 5 for a wing by its place from the wall, and for a rail or a flown batten 1.15, a twentieth of its
	 * metres from the centre line and half its bank, so that what hangs over the back of the hall comes last.
	 */
	double RankOf(const FScreenPanel& Panel);

	/**
	 * How much later than the LED wall a panel takes a thing, for each rank it has.
	 */
	namespace PanelDelays
	{
		/**
		 * A stroke of the heart on the star's edge, seconds.
		 */
		inline constexpr double HeartOnEdgeSeconds = 0.085;

		/**
		 * The same, beats.
		 */
		inline constexpr double HeartOnEdgeBeats = HeartOnEdgeSeconds * Score::Tempo / 60.0;

		/**
		 * A stroke of the heart on the star's skin, seconds.
		 */
		inline constexpr double HeartOnSkinSeconds = 0.06;

		/**
		 * The same, beats.
		 */
		inline constexpr double HeartOnSkinBeats = HeartOnSkinSeconds * Score::Tempo / 60.0;

		/**
		 * The cut to the star's skin, beats.
		 */
		inline constexpr double SkinCutBeats = 0.5;
	}
}
