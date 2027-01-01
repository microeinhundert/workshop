#include "Fixtures/HoistMechanics.h"

#include "Async/ParallelFor.h"
#include "HoistPersonality.h"
#include "VenueLayout.h"

namespace Perihelion
{
	namespace
	{
		using Mechanics::FMotion;
		using Personalities::Hoist;
		using Personalities::HoistReach;

		/**
		 * The share of its acceleration a hoist plans to brake with, so
		 * it still has some in hand where the height it is after moves.
		 */
		constexpr double BrakingShare = 0.5;

		/**
		 * How near its height a hoist counts as there and stops,
		 * metres: a millionth of a millimetre, the rounding of a step.
		 */
		constexpr double RestingOffset = 1e-9;

		/**
		 * The lowest and the highest a hoist's end can be asked to hang, metres: those of a truss at the ends
		 * of what `CommandRanges` takes, 0 to 30 m and tilted by 45° at most, with some to spare.
		 */
		constexpr double Ends[] = {-3.0, 33.0};

		/**
		 * How far off its height a hoist is still following it, metres, and not on its way there.
		 */
		constexpr double FollowingOffset = 0.001;

		/**
		 * The index of the baffles' line among the hoists: the one after the trusses' two each.
		 */
		constexpr int32 BafflesLine = 2 * MovingCarrierCount;

		/**
		 * The height of the baffles, metres: how much of each hangs down when they are in.
		 */
		double BaffleHeight()
		{
			return VenueLayout::Baffles()[0].Height;
		}

		/**
		 * Writes into a frame what hangs from the hoists' ends at some heights.
		 */
		void Hang(const FHoistMechanics::FHeights& Heights, FShowFrame& Frame)
		{
			for (int32 Index = 0; Index < MovingCarrierCount; ++Index)
			{
				const double Left = Heights[2 * Index];
				const double Right = Heights[2 * Index + 1];
				FTrussState& Truss = *RigLayout::EntryFor(RigLayout::MovingCarriers()[Index], Frame.Rails, Frame.Flown);
				Truss.Height = (Left + Right) / 2.0;
				Truss.Tilt = FMath::RadiansToDegrees(FMath::Asin(FMath::Clamp((Right - Left) / (2.0 * HoistReach), -1.0, 1.0)));
			}

			Frame.Show.BafflesDown = FMath::Clamp(Heights[BafflesLine] / BaffleHeight(), 0.0, 1.0);
		}

		/**
		 * A hoist's motion one step on, after a height that has moved from where it was asked before: where the step
		 * left it, and the speed it takes over the next one, so what hangs from it is drawn on its real way between two
		 * steps. It lands on the height where a step takes it there at about the height's own speed, and otherwise
		 * closes in at the most speed it can still brake from, on top of the height's.
		 */
		FMotion Following(const FMotion& Motion, const double Before, const double Asked, const double StepSeconds)
		{
			const double MostChange = Hoist.Acceleration * StepSeconds;
			const double Moved = (Asked - Before) / StepSeconds;
			// A height that jumped, as a command makes it, has no speed to go along with.
			const double Along = FMath::Abs(Moved) <= Hoist.Speed ? Moved : 0.0;
			const double Position = Motion.Position + Motion.Velocity * StepSeconds;
			const double Offset = Asked - Position;

			if (Along == 0.0 && FMath::Abs(Offset) < RestingOffset && FMath::Abs(Motion.Velocity) <= MostChange)
			{
				return FMotion{.Position = Asked, .Velocity = 0.0};
			}

			if (const double Landing = Along + Offset / StepSeconds; FMath::Abs(Landing) <= Hoist.Speed && FMath::Abs(Landing - Motion.Velocity) <= MostChange && FMath::Abs(Landing - Along) <= MostChange)
			{
				return FMotion{.Position = Position, .Velocity = Landing};
			}

			const double Closing = FMath::Sign(Offset) * FMath::Sqrt(2.0 * BrakingShare * Hoist.Acceleration * FMath::Abs(Offset));
			const double Wanted = FMath::Clamp(Along + Closing, -Hoist.Speed, Hoist.Speed);

			return FMotion{.Position = Position, .Velocity = Motion.Velocity + FMath::Clamp(Wanted - Motion.Velocity, -MostChange, MostChange)};
		}
	}

	FHoistMechanics::FHeights FHoistMechanics::HeightsOf(const FShowFrame& Frame)
	{
		FHeights Heights;

		for (int32 Index = 0; Index < MovingCarrierCount; ++Index)
		{
			const FTrussState Truss = RigLayout::CarrierState(Frame, RigLayout::MovingCarriers()[Index]);
			const double Rise = HoistReach * FMath::Sin(FMath::DegreesToRadians(Truss.Tilt));
			Heights[2 * Index] = Truss.Height - Rise;
			Heights[2 * Index + 1] = Truss.Height + Rise;
		}

		Heights[BafflesLine] = Frame.Show.BafflesDown * BaffleHeight();

		return Heights;
	}

	double FHoistMechanics::LongestWaySeconds()
	{
		// Besides the way at its speed, it starts up and brakes, the second more softly.
		return (Ends[1] - Ends[0]) / Hoist.Speed + Hoist.Speed / Hoist.Acceleration * (1.0 + 1.0 / BrakingShare);
	}

	TStaticArray<FHoistMechanics, 2> FHoistMechanics::Extremes()
	{
		TStaticArray<FHoistMechanics, 2> Extremes;

		for (int32 End = 0; End < 2; ++End)
		{
			for (FLine& Line : Extremes[End].Lines)
			{
				Line = FLine{.Motion = FMotion{.Position = Ends[End], .Velocity = 0.0}, .Asked = Ends[End]};
			}
		}

		return Extremes;
	}

	void FHoistMechanics::Settle(const FHeights& Before, const FHeights& Asked, const double StepSeconds)
	{
		for (int32 Index = 0; Index < LineCount; ++Index)
		{
			const double Speed = FMath::Clamp((Asked[Index] - Before[Index]) / StepSeconds, -Hoist.Speed, Hoist.Speed);
			Lines[Index] = FLine{.Motion = FMotion{.Position = Asked[Index], .Velocity = Speed}, .Asked = Asked[Index]};
		}
	}

	void FHoistMechanics::TakeTravelling(const FHoistMechanics& RunUp)
	{
		for (int32 Index = 0; Index < LineCount; ++Index)
		{
			if (const FLine& Line = RunUp.Lines[Index]; FMath::Abs(Line.Motion.Position - Line.Asked) > FollowingOffset)
			{
				Lines[Index] = Line;
			}
		}
	}

	bool FHoistMechanics::HangsLike(const FHoistMechanics& Others) const
	{
		for (int32 Index = 0; Index < LineCount; ++Index)
		{
			const FMotion& Motion = Lines[Index].Motion;
			const FMotion& Other = Others.Lines[Index].Motion;

			if (!FMath::IsNearlyEqual(Motion.Position, Other.Position, 1e-6) || !FMath::IsNearlyEqual(Motion.Velocity, Other.Velocity, 1e-6))
			{
				return false;
			}
		}

		return true;
	}

	bool FHoistMechanics::Run(const FHeights& Asked, const double StepSeconds)
	{
		bool bIsAnyMoving = false;

		for (int32 Index = 0; Index < LineCount; ++Index)
		{
			FLine& Line = Lines[Index];
			Line.Motion = Following(Line.Motion, Line.Asked, Asked[Index], StepSeconds);
			Line.Asked = Asked[Index];
			bIsAnyMoving |= Line.Motion.Velocity != 0.0 || Line.Motion.Position != Line.Asked;
		}

		return bIsAnyMoving;
	}

	void FHoistMechanics::RunThrough(const TConstArrayView<FHeights> AskedFromLast, const double StepSeconds)
	{
		ParallelFor(LineCount, [this, AskedFromLast, StepSeconds](const int32 Index) {
			FLine Line = Lines[Index];

			for (int32 Back = AskedFromLast.Num() - 1; Back >= 0; --Back)
			{
				const double Asked = AskedFromLast[Back][Index];
				Line = FLine{.Motion = Following(Line.Motion, Line.Asked, Asked, StepSeconds), .Asked = Asked};
			}

			Lines[Index] = Line;
		});
	}

	FHoistMechanics::FHeights FHoistMechanics::HeightsAt(const double Seconds) const
	{
		FHeights Heights;

		for (int32 Index = 0; Index < LineCount; ++Index)
		{
			Heights[Index] = Lines[Index].Motion.Position + Lines[Index].Motion.Velocity * Seconds;
		}

		return Heights;
	}

	void FHoistMechanics::Show(FShowFrame& Frame, const double Seconds) const
	{
		Hang(HeightsAt(Seconds), Frame);
	}

	void FHoistMechanics::ShowTravelling(const FHeights& Hung, FShowFrame& Frame)
	{
		FHeights Heights = HeightsOf(Frame);
		bool bIsAnyTravelling = false;

		for (int32 Index = 0; Index < LineCount; ++Index)
		{
			if (FMath::Abs(Hung[Index] - Heights[Index]) > FollowingOffset)
			{
				Heights[Index] = Hung[Index];
				bIsAnyTravelling = true;
			}
		}

		if (bIsAnyTravelling)
		{
			Hang(Heights, Frame);
		}
	}
}
