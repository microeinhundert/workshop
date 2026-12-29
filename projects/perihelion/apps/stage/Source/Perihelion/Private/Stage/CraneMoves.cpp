#include "Stage/CraneMoves.h"

#include "Score.h"
#include "Score/Envelope.h"

namespace Perihelion::CraneMoves
{
	namespace
	{
		/**
		 * One move of the arm: when it begins and lands, seconds of the show, and the mark it lands on.
		 */
		struct FMove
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
			 * The mark's place across the stage, metres.
			 */
			double Across = 0.0;

			/**
			 * The mark's height, metres.
			 */
			double Up = 0.0;
		};

		/**
		 * The moves, as the design sheet has them (`projects/perihelion/docs/design-sheet/views.md`):
		 * across and up through the opening, a long sink through the breakdown to look in under the low
		 * battens, across the build to hold over the drop, up and away in it, down across the finale's
		 * first beat, and two shorter ones through the dark acts, back to where the opening starts from.
		 */
		constexpr FMove Moves[] = {
			{.Start = 0.4, .End = 12.4, .Across = 6.5, .Up = 12.4},
			{.Start = 15.2, .End = 28.6, .Across = 11.5, .Up = 6.4},
			{.Start = 31.2, .End = 43.6, .Across = -3.0, .Up = 10.4},
			{.Start = 46.4, .End = 54.6, .Across = -12.0, .Up = 12.8},
			{.Start = 57.4, .End = 68.4, .Across = -1.0, .Up = 8.2},
			{.Start = 71.6, .End = 80.2, .Across = -8.5, .Up = 11.4},
			{.Start = 83.0, .End = 87.4, .Across = -9.5, .Up = 9.0},
		};

		/**
		 * How far out the camera stands, metres from the stage's zero line.
		 */
		constexpr double Out = 42.0;

		/**
		 * The seconds an arm takes from rest to its speed in a move of `FullMove` or longer.
		 */
		constexpr double Begin = 3.0;

		/**
		 * The seconds it takes from there to a stop, longer than it takes to start: its weight carries it.
		 */
		constexpr double Land = 4.6;

		/**
		 * The seconds of a move that takes the whole of both; a shorter one starts and stops in its share of them.
		 */
		constexpr double FullMove = 8.0;

		/**
		 * The seconds the height follows the sweep by, so a move lands on one axis.
		 */
		constexpr double HeightDelay = 0.7;

		/**
		 * How far past its mark a move lands, a share of its way.
		 */
		constexpr double Past = 0.012;

		/**
		 * The seconds before the landing the arm starts easing back from there.
		 */
		constexpr double BackBefore = 0.6;

		/**
		 * The seconds after the landing it stands on its mark by.
		 */
		constexpr double BackAfter = 1.4;

		/**
		 * The seconds the hand on the head follows the arm by.
		 */
		constexpr double HeadDelay = 0.25;

		/**
		 * One of the slow swings a held arm or head wanders in. It goes round a whole number of times in a show, so the
		 * show starts over without a jump, and no two go round together, so the wander never repeats within it.
		 */
		struct FWander
		{
			/**
			 * How far it swings either way, metres of the arm or degrees of the head.
			 */
			double Reach = 0.0;

			/**
			 * How often it goes round in a show.
			 */
			int32 Turns = 0;

			/**
			 * Where in its round it stands at the show's start, radians.
			 */
			double Phase = 0.0;
		};

		/**
		 * The arm's wander across the stage.
		 */
		constexpr FWander ArmAcross[] = {{0.03, 13, 0.4}, {0.012, 31, 2.1}};

		/**
		 * The arm's wander up and down.
		 */
		constexpr FWander ArmUp[] = {{0.025, 17, 1.3}, {0.01, 37, 0.2}};

		/**
		 * The head's wander from side to side.
		 */
		constexpr FWander HeadPan[] = {{0.06, 14, 0.9}, {0.035, 29, 4.0}, {0.015, 47, 1.7}};

		/**
		 * The head's wander up and down.
		 */
		constexpr FWander HeadTilt[] = {{0.035, 16, 2.6}, {0.02, 33, 0.5}, {0.01, 53, 3.3}};

		/**
		 * Where a hand has wandered to at a moment of the show.
		 */
		double WanderAt(const TConstArrayView<FWander> Swings, const double Seconds)
		{
			double Off = 0.0;

			for (const FWander& Swing : Swings)
			{
				Off += Swing.Reach * FMath::Sin(UE_DOUBLE_TWO_PI * Swing.Turns * Seconds / Score::LoopSeconds + Swing.Phase);
			}

			return Off;
		}

		/**
		 * One axis of the arm on its way from where it stands to a mark over a move, landing past it and easing back.
		 */
		double Moved(const double From, const double To, const FMove& Move, const double Delay, const double Seconds)
		{
			const double Share = FMath::Min((Move.End - Move.Start) / FullMove, 1.0);
			const double Over = (To - From) * Past;
			const double Landed = Move.End + Delay;

			return From + (To - From + Over) * Envelope::EvenMove(Seconds, Move.Start + Delay, Landed, Begin * Share, Land * Share) - Over * Envelope::SoftFade(Seconds, Landed - BackBefore, Landed + BackAfter);
		}

		/**
		 * Where the arm carries the camera at a moment of the show, without the hand's wander.
		 */
		FVector Carried(const double Seconds)
		{
			const FMove& Last = Moves[UE_ARRAY_COUNT(Moves) - 1];
			FVector Place(Last.Across, Last.Up, Out);

			for (const FMove& Move : Moves)
			{
				Place.X = Moved(Place.X, Move.Across, Move, 0.0, Seconds);
				Place.Y = Moved(Place.Y, Move.Up, Move, HeightDelay, Seconds);
			}

			return Place;
		}

		/**
		 * The turn, degrees, that faces a camera at a place toward the stage's centre.
		 */
		double TurnToCentre(const FVector& Place)
		{
			return FMath::RadiansToDegrees(FMath::Atan2(Place.X, Place.Z));
		}
	}

	FCranePose At(const double Seconds)
	{
		const double Show = FMath::Fmod(FMath::Fmod(Seconds, Score::LoopSeconds) + Score::LoopSeconds, Score::LoopSeconds);
		const FVector Place = Carried(Show);

		// The show's first move starts later than the head follows, so it holds over the loop's end.
		return FCranePose{
			.Position = Place + FVector(WanderAt(ArmAcross, Show), WanderAt(ArmUp, Show), 0.0),
			.Pan = TurnToCentre(Carried(FMath::Max(Show - HeadDelay, 0.0))) - TurnToCentre(Place) + WanderAt(HeadPan, Show),
			.Tilt = WanderAt(HeadTilt, Show),
		};
	}
}
