#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	class IScoreSource;

	/**
	 * Where the crane's operators have its camera at one moment, in the stage plan.
	 */
	struct FCranePose
	{
		/**
		 * Where the camera stands, metres.
		 */
		FVector Position = FVector::ZeroVector;

		/**
		 * How fast it moves, metres a second.
		 */
		FVector Velocity = FVector::ZeroVector;

		/**
		 * How far its head is turned off the stage's centre, degrees, positive to
		 * the left: behind the arm while it travels, and by the hand's wander.
		 */
		double Pan = 0.0;

		/**
		 * How far it is tilted off its framing, degrees, positive up: the hand's wander.
		 */
		double Tilt = 0.0;
	};

	/**
	 * One move of the arm: when it begins and lands, seconds of the score, and the mark it lands on.
	 */
	struct FCraneMove
	{
		/**
		 * When the arm starts to swing.
		 */
		double Start = 0.0;

		/**
		 * When it has landed.
		 */
		double End = 0.0;

		/**
		 * The mark it lands on, by its place among those of the design.
		 */
		int32 Mark = 0;

		/**
		 * The mark's place across the stage, metres.
		 */
		double Across = 0.0;

		/**
		 * The mark's height, metres.
		 */
		double Up = 0.0;
	};

	/**
	 * How the Crane is flown over a score: an operator's seven moves, one after the other, that begin gently, travel,
	 * land a touch past their mark and on one axis, ease back onto it and hold, with the small wander of the hands on a
	 * counterweighted arm (`projects/perihelion/docs/research/key-light-and-camera.md#how-a-crane-is-flown`). Over the
	 * built-in score they stand on their seconds, and over any other each begins on a phrase, and every act with one.
	 *
	 * It starts and ends where the last move lands, so one part of a show leads into the next
	 * without a jump, and the built-in opening into any. It is laid out once, so a moment has
	 * one pose however it was reached, and never changes, so several threads may ask it at once.
	 */
	class FCraneFlight
	{
	public:
		/**
		 * The flight over a score from one of its moments to another, seconds, over as many rounds of it as that
		 * takes. Where the show goes round, the flight begins again at the second of them.
		 */
		FCraneFlight(const IScoreSource& Score, double FromSeconds, double ToSeconds, bool bGoesRound);

		/**
		 * The flight over a score up to one of its moments that takes the arm over from another flight, in whatever it
		 * does at a moment of that one's: it ends its move, and goes on from there with what the score has after.
		 */
		FCraneFlight(const IScoreSource& Score, double FromSeconds, double ToSeconds, const FCraneFlight& Before, double BeforeSeconds);

		/**
		 * Where the camera stands and looks at a moment of the score, seconds, under 0 in the opening before it. The
		 * hands wander by the seconds of the whole show, which go on from one score to the next.
		 */
		FCranePose At(double Seconds, double ShowSeconds) const;

		/**
		 * The same over the built-in score, which goes round in its 90 s.
		 */
		static FCranePose OverBuiltIn(double Seconds);

		/**
		 * Whether the arm stands still at a moment of the score where every flight starts from.
		 */
		bool IsHomeAt(double Seconds) const;

	private:
		/**
		 * The last move that has begun by a moment of the round, which always has one before the first beat.
		 */
		const FCraneMove& LastMoveAt(double Seconds) const;

		/**
		 * A moment taken into the round the flight is laid out for.
		 */
		double InRound(double Seconds) const;

		/**
		 * Where the arm carries the camera at a moment of the round, without the hand's wander.
		 */
		FVector Carried(double Seconds) const;

		/**
		 * The moves, in their order, those of the built-in show's end before the first beat.
		 */
		TArray<FCraneMove> Moves;

		/**
		 * How long the flight is before it begins again, seconds; none where it does not.
		 */
		TOptional<double> RoundSeconds;
	};
}
