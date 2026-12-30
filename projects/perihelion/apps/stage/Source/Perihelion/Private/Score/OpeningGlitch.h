#pragma once

#include "CoreMinimal.h"

/**
 * How the opening's second shot becomes its third (`projects/perihelion/docs/design-sheet/opening.md`): the skin breaks
 * into the sun in steps, one list for the pictures and the sound.
 */
namespace Perihelion::Opening
{
	/**
	 * One step of the glitch, which lasts until the next.
	 */
	struct FGlitchStep
	{
		/**
		 * The beat it starts on.
		 */
		double Beat = 0.0;

		/**
		 * The share of the pictures that is the sun's, 0 to 1. It never falls.
		 */
		double Sun = 0.0;

		/**
		 * The share of them that is torn, 0 to 1. Where any is, the fire hangs still and the bed stutters.
		 */
		double Torn = 0.0;
	};

	/**
	 * The steps, in order. The last is the sun whole and still, and lasts as long as the shot.
	 */
	TConstArrayView<FGlitchStep> GlitchSteps();

	/**
	 * The step that shows at a beat, by its place among them; none before the first and from the last on.
	 */
	TOptional<int32> GlitchAt(double Beat);

	/**
	 * How far the hall's light has gone over from the fire's to
	 * the sun's at a beat, 0 to 1: evenly, as no lamp glitches.
	 */
	double SunRisenAt(double Beat);
}
