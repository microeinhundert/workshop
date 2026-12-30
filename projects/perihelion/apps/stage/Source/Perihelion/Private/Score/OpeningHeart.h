#pragma once

#include "CoreMinimal.h"

/**
 * The heart the opening beats with: its strokes, one list for the pictures, the lamps and the sound.
 */
namespace Perihelion::Opening
{
	/**
	 * One stroke of the heart.
	 */
	struct FStroke
	{
		/**
		 * The beat it falls on.
		 */
		double Beat = 0.0;

		/**
		 * How strong it is, a share of the first stroke's.
		 */
		double Strength = 1.0;
	};

	/**
	 * Every stroke, in order (`projects/perihelion/docs/design-sheet/opening.md`): pairs
	 * every two beats that weaken from beat 8 on, slow through the crossing and are
	 * still in the ring, and that return under the name, a stroke a beat at the end.
	 */
	TConstArrayView<FStroke> Strokes();

	/**
	 * The heart's light at a beat, 0 at rest and near 1 at the height of a stroke of full
	 * strength: up within a seventh of a beat, half gone a quarter of a beat after.
	 */
	double HeartAt(double Beat);

	/**
	 * The light a pair of strokes gives as one swell, in the same measure: up with the first as
	 * fast, carried on by the second without a fall between, and two thirds gone by the next pair.
	 * Two strokes of a pair fall closer than two flashes may (`FlashLimits::LeastSeconds`), so what
	 * lights a large part of the hall follows this, and the second stroke shows in what moves.
	 */
	double SwellAt(double Beat);

	/**
	 * How far the strokes up to a beat have carried on what flows with the heart, in strokes
	 * of full strength: each pushes it on over half a beat, and it never runs back.
	 */
	double CarriedAt(double Beat);
}
