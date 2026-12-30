#pragma once

/**
 * How the opening's first shot becomes its second (`projects/perihelion/docs/design-sheet/opening.md`): the star's
 * skin catches fire along the edge and spreads from it, on the LED wall first and on every other screen in its turn.
 */
namespace Perihelion::Opening
{
	/**
	 * The beat the skin begins to catch on, just before a pair of strokes.
	 */
	inline constexpr double IgnitionBeat = 9.9;

	/**
	 * The beat the whole LED wall has caught on.
	 */
	inline constexpr double IgnitedBeat = 12.9;

	/**
	 * How far the fire has spread over the LED wall at a beat, 0 to 1:
	 * slowly at first, and with a small surge at each stroke of the heart.
	 */
	double SpreadAt(double Beat);

	/**
	 * The beat of the skin's own movement at a beat: it hardly moves as it
	 * begins to catch, and has its own pace once the LED wall has caught.
	 */
	double SkinBeatAt(double Beat);

	/**
	 * How far a screen beside the LED wall has caught at a beat, 0 to 1, by its rank.
	 */
	double KindledAt(double Rank, double Beat);

	/**
	 * How much of the edge such a screen still shows at a beat, 0 to 1: all of it until its turn.
	 */
	double EdgeLeftAt(double Rank, double Beat);
}
