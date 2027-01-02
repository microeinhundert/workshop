#include "Stage/CraneFlight.h"

#include "Algo/BinarySearch.h"

#include "Score.h"
#include "Score/Envelope.h"
#include "Score/Music.h"
#include "Score/ScoreSource.h"
#include "Stage/ShowSteps.h"

namespace Perihelion
{
	namespace
	{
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
		 * One of the slow swings a held arm or head wanders in. It goes round a
		 * whole number of times in the built-in show, so that starts over without a
		 * jump, and no two go round together, so the wander never repeats within it.
		 */
		struct FWander
		{
			/**
			 * How far it swings either way, metres of the arm or degrees of the head.
			 */
			double Reach = 0.0;

			/**
			 * How often it goes round in the built-in show.
			 */
			int32 Turns = 0;

			/**
			 * Where in its round it stands at the show's first beat, radians.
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
		 * The seconds after the landing the camera stands still by: the height's delay, the ease back and the head's.
		 */
		constexpr double Settling = HeightDelay + BackAfter + HeadDelay;

		/**
		 * The shortest the arm holds where it landed before it swings again, seconds: until it stands
		 * still, and less than the shortest hold of the design.
		 */
		constexpr double ShortestHold = 2.4;

		static_assert(ShortestHold > Settling, "The arm stands still before it swings again.");

		/**
		 * How fast the arm is flown home at most, metres a second, a little under the fastest of the design.
		 */
		constexpr double HomeSpeed = 2.0;

		/**
		 * How much later than the moment itself a place is looked at for the camera's speed, seconds.
		 */
		constexpr double SpeedStep = 0.01;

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
		 * The turn, degrees, that faces a camera at a place toward the stage's centre.
		 */
		double TurnToCentre(const FVector& Place)
		{
			return FMath::RadiansToDegrees(FMath::Atan2(Place.X, Place.Z));
		}

		/**
		 * A moment a move may begin at.
		 */
		struct FCue
		{
			/**
			 * The moment, seconds of the score.
			 */
			double Seconds = 0.0;

			/**
			 * Whether an act begins there, which always begins with a move.
			 */
			bool bIsAct = false;
		};

		/**
		 * The moves over the built-in score, as the design sheet has them
		 * (`projects/perihelion/docs/design-sheet/views.md`): across and up through the opening,
		 * a long sink through the breakdown to look in under the low battens, across the build
		 * to hold over the drop, up and away in it, down across the finale's first beat, and two
		 * shorter ones through the dark acts, back to where the opening starts from.
		 */
		constexpr FCraneMove Design[] = {
			{.Start = 0.4, .End = 12.4, .Across = 6.5, .Up = 12.4},
			{.Start = 15.2, .End = 28.6, .Across = 11.5, .Up = 6.4},
			{.Start = 31.2, .End = 43.6, .Across = -3.0, .Up = 10.4},
			{.Start = 46.4, .End = 54.6, .Across = -12.0, .Up = 12.8},
			{.Start = 57.4, .End = 68.4, .Across = -1.0, .Up = 8.2},
			{.Start = 71.6, .End = 80.2, .Across = -8.5, .Up = 11.4},
			{.Start = 83.0, .End = 87.4, .Across = -9.5, .Up = 9.0},
		};

		/**
		 * How many they are.
		 */
		constexpr int32 MarkCount = UE_ARRAY_COUNT(Design);

		/**
		 * The place among them of the last, whose mark the crane starts from and comes home to.
		 */
		constexpr int32 Home = MarkCount - 1;

		/**
		 * The move of the design to one of its marks, begun at another moment.
		 */
		FCraneMove MoveTo(const int32 Mark, const double Start)
		{
			FCraneMove Move = Design[Mark];
			Move.Mark = Mark;
			Move.End += Start - Move.Start;
			Move.Start = Start;

			return Move;
		}

		/**
		 * The flight home from one of the marks, begun at a moment: the last move where that is the
		 * next, and else one that takes the time the arm needs for the way.
		 */
		FCraneMove MoveHome(const int32 Mark, const double Start)
		{
			FCraneMove Move = MoveTo(Home, Start);

			if (Mark + 1 == Home)
			{
				return Move;
			}

			const double Way = (1.0 + Past) * FVector2D::Distance(FVector2D(Design[Mark].Across, Design[Mark].Up), FVector2D(Move.Across, Move.Up));
			// At an even speed but for the start and the landing, which each go half as far in their time.
			Move.End = Start + FMath::Max(FullMove, Way / HomeSpeed + (Begin + Land) / 2.0);

			return Move;
		}

		/**
		 * Whether the arm may begin a move at a cue after it landed at a moment: at a phrase once it has held, and at
		 * an act, which is to begin with one, as soon as its height has landed too.
		 */
		bool IsFreeAt(const FCue& Cue, const double Landed)
		{
			return Cue.Seconds >= Landed + (Cue.bIsAct ? HeightDelay : ShortestHold);
		}

		/**
		 * Whether the arm, landed on one of the marks at a moment, stands still at home by
		 * another, seconds, where it may leave at one of the cues to come.
		 */
		bool HasWayHome(const int32 Mark, const double Landed, const TConstArrayView<FCue> Cues, const double BySeconds)
		{
			if (Mark == Home)
			{
				return Landed + Settling <= BySeconds;
			}

			const FCue* const Cue = Cues.FindByPredicate([Landed](const FCue& Each) {
				return IsFreeAt(Each, Landed);
			});

			return Cue != nullptr && MoveHome(Mark, Cue->Seconds).End + Settling <= BySeconds;
		}

		/**
		 * When a move may begin in a score up to one of its moments, seconds.
		 */
		TArray<FCue> CuesOf(const IScoreSource& Score, const double ToSeconds)
		{
			const FMusic& Music = Score.Music();
			const bool bIsBuiltIn = &Score == &Score::BuiltIn().Get();
			TArray<FCue> Cues;

			const int32 Rounds = FMath::CeilToInt32(ToSeconds / Music.LengthSeconds());

			for (int32 Index = 0; Index < Rounds; ++Index)
			{
				const double Round = Index * Music.LengthSeconds();

				if (bIsBuiltIn)
				{
					for (const FCraneMove& Move : Design)
					{
						Cues.Add({.Seconds = Round + Move.Start});
					}

					continue;
				}

				double Beat = 0.0;

				while (Beat < Music.EndBeat())
				{
					Cues.Add({.Seconds = Round + Music.SecondsAt(Beat), .bIsAct = Music.MomentAt(Beat).ActBeat == 0.0});
					// A phrase is a beat at least, so half of one past its start the next to start is the one after it.
					Beat = Music.PhraseFrom(Beat + 0.5);
				}
			}

			return Cues;
		}

		/**
		 * One axis of the arm on its way from where it stands to a mark over a move, landing past it and easing back.
		 */
		double Moved(const double From, const double To, const FCraneMove& Move, const double Delay, const double Seconds)
		{
			const double Share = FMath::Min((Move.End - Move.Start) / FullMove, 1.0);
			const double Over = (To - From) * Past;
			const double Landed = Move.End + Delay;

			return From + (To - From + Over) * Envelope::EvenMove(Seconds, Move.Start + Delay, Landed, Begin * Share, Land * Share) - Over * Envelope::SoftFade(Seconds, Landed - BackBefore, Landed + BackAfter);
		}

		/**
		 * Adds the moves of a flight that goes on after its last one over some cues, so that it is home by a moment.
		 */
		void FlyOn(const TConstArrayView<FCue> Cues, const double ToSeconds, TArray<FCraneMove>& Moves)
		{
			int32 Mark = Moves.Last().Mark;
			double Landed = Moves.Last().End;

			for (int32 Index = 0; Index < Cues.Num(); ++Index)
			{
				const FCue& Cue = Cues[Index];
				const TConstArrayView<FCue> Later = Cues.RightChop(Index + 1);

				if (!IsFreeAt(Cue, Landed))
				{
					continue;
				}

				const int32 Next = (Mark + 1) % MarkCount;
				const FCraneMove Onward = MoveTo(Next, Cue.Seconds);
				const FCue* const Act = Later.FindByPredicate([](const FCue& Each) {
					return Each.bIsAct;
				});

				// A phrase leaves the arm free for the act to come, which is to begin with a move.
				const bool bIsFreeByAct = Cue.bIsAct || Act == nullptr || Onward.End + ShortestHold <= Act->Seconds;

				if (bIsFreeByAct && HasWayHome(Next, Onward.End, Later, ToSeconds))
				{
					Moves.Add(Onward);
					Mark = Next;
					Landed = Onward.End;
				}
				else if (Mark != Home && !HasWayHome(Mark, Landed, Later, ToSeconds))
				{
					Moves.Add(MoveHome(Mark, Cue.Seconds));
					break;
				}
			}
		}
	}

	FCraneFlight::FCraneFlight(const IScoreSource& Score, const double FromSeconds, const double ToSeconds, const bool bGoesRound) : RoundSeconds(bGoesRound ? ToSeconds : TOptional<double>())
	{
		for (int32 Mark = 0; Mark <= Home; ++Mark)
		{
			Moves.Add(MoveTo(Mark, Design[Mark].Start - Score::LoopSeconds));
		}

		TArray<FCue> Cues = CuesOf(Score, ToSeconds);
		const int32 Begun = Algo::UpperBoundBy(Cues, FromSeconds, &FCue::Seconds);

		// The first moment stands for what began before it.
		if (Begun > 0)
		{
			Cues.RemoveAt(0, Begun);
			Cues.Insert({.Seconds = FromSeconds, .bIsAct = true}, 0);
		}

		FlyOn(Cues, ToSeconds, Moves);
	}

	FCraneFlight::FCraneFlight(const IScoreSource& Score, const double FromSeconds, const double ToSeconds, const FCraneFlight& Before, const double BeforeSeconds)
	{
		const double Moment = Before.InRound(BeforeSeconds);

		for (FCraneMove Move : Before.Moves)
		{
			if (Move.Start <= Moment)
			{
				Move.Start += FromSeconds - Moment;
				Move.End += FromSeconds - Moment;
				Moves.Add(Move);
			}
		}

		const TArray<FCue> Cues = CuesOf(Score, ToSeconds);
		FlyOn(MakeArrayView(Cues).RightChop(Algo::UpperBoundBy(Cues, FromSeconds, &FCue::Seconds)), ToSeconds, Moves);
	}

	double FCraneFlight::InRound(const double Seconds) const
	{
		return RoundSeconds ? ShowSteps::Wrapped(Seconds, *RoundSeconds) : Seconds;
	}

	FVector FCraneFlight::Carried(const double Seconds) const
	{
		FVector Place(Design[Home].Across, Design[Home].Up, Out);

		for (const FCraneMove& Move : Moves)
		{
			if (Seconds <= Move.Start)
			{
				break;
			}

			Place.X = Moved(Place.X, Move.Across, Move, 0.0, Seconds);
			Place.Y = Moved(Place.Y, Move.Up, Move, HeightDelay, Seconds);
		}

		return Place;
	}

	FCranePose FCraneFlight::At(const double Seconds, const double ShowSeconds) const
	{
		const double Moment = InRound(Seconds);
		const FVector Arm = Carried(Moment);

		/**
		 * Where the hand on the arm has the camera some seconds after the moment, from where the arm carries it.
		 */
		const auto Held = [ShowSeconds](const FVector& Place, const double Later) {
			return Place + FVector(WanderAt(ArmAcross, ShowSeconds + Later), WanderAt(ArmUp, ShowSeconds + Later), 0.0);
		};

		const FVector Position = Held(Arm, 0.0);

		return FCranePose{
			.Position = Position,
			.Velocity = (Held(Carried(InRound(Seconds + SpeedStep)), SpeedStep) - Position) / SpeedStep,
			.Pan = TurnToCentre(Carried(Moment - HeadDelay)) - TurnToCentre(Arm) + WanderAt(HeadPan, ShowSeconds),
			.Tilt = WanderAt(HeadTilt, ShowSeconds),
		};
	}

	const FCraneMove& FCraneFlight::LastMoveAt(const double Seconds) const
	{
		return Moves[FMath::Max(Algo::UpperBoundBy(Moves, Seconds, &FCraneMove::Start) - 1, 0)];
	}

	bool FCraneFlight::IsHomeAt(const double Seconds) const
	{
		const double Moment = InRound(Seconds);
		const FCraneMove& Last = LastMoveAt(Moment);

		return Last.Mark == Home && Last.End + Settling <= Moment;
	}

	FCranePose FCraneFlight::OverBuiltIn(const double Seconds)
	{
		static const FCraneFlight Flight(Score::BuiltIn().Get(), 0.0, Score::LoopSeconds, true);

		return Flight.At(Seconds, Seconds);
	}
}
