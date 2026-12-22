#include "Fixtures/HoistMechanics.h"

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
		 * The share of its acceleration a hoist plans to brake with, so it still has some in hand where the height it
		 * is after moves.
		 */
		constexpr double BrakingShare = 0.5;

		/**
		 * How near its height a hoist counts as there and stops, metres: a millionth of a millimetre, the rounding of a
		 * step.
		 */
		constexpr double RestingOffset = 1e-9;

		/**
		 * The trusses on hoists, the rails first and then the flown battens.
		 */
		constexpr int32 TrussCount = RailCount + FlownBattenCount;

		/**
		 * The index of the baffles' line among the hoists: the one after the trusses' two each.
		 */
		constexpr int32 BafflesLine = 2 * TrussCount;

		/**
		 * The height of the baffles, metres: how much of each hangs down when they are in.
		 */
		double BaffleHeight()
		{
			return VenueLayout::Baffles()[0].Height;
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

		for (int32 Index = 0; Index < TrussCount; ++Index)
		{
			const FTrussState& Truss = Index < RailCount ? Frame.Rails[Index] : Frame.Flown[Index - RailCount];
			const double Rise = HoistReach * FMath::Sin(FMath::DegreesToRadians(Truss.Tilt));
			Heights[2 * Index] = Truss.Height - Rise;
			Heights[2 * Index + 1] = Truss.Height + Rise;
		}

		Heights[BafflesLine] = Frame.Show.BafflesDown * BaffleHeight();

		return Heights;
	}

	void FHoistMechanics::Settle(const FHeights& Before, const FHeights& Asked, const double StepSeconds)
	{
		for (int32 Index = 0; Index < LineCount; ++Index)
		{
			const double Speed = FMath::Clamp((Asked[Index] - Before[Index]) / StepSeconds, -Hoist.Speed, Hoist.Speed);
			Lines[Index] = FLine{.Motion = FMotion{.Position = Asked[Index], .Velocity = Speed}, .Asked = Asked[Index]};
		}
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

	void FHoistMechanics::Show(FShowFrame& Frame, const double Seconds) const
	{
		/**
		 * Where a hoist's end hangs that part of a step after the last one, metres.
		 */
		const auto HeightAt = [this, Seconds](const int32 Index) {
			return Lines[Index].Motion.Position + Lines[Index].Motion.Velocity * Seconds;
		};

		for (int32 Index = 0; Index < TrussCount; ++Index)
		{
			const double Left = HeightAt(2 * Index);
			const double Right = HeightAt(2 * Index + 1);
			FTrussState& Truss = Index < RailCount ? Frame.Rails[Index] : Frame.Flown[Index - RailCount];
			Truss.Height = (Left + Right) / 2.0;
			Truss.Tilt = FMath::RadiansToDegrees(FMath::Asin(FMath::Clamp((Right - Left) / (2.0 * HoistReach), -1.0, 1.0)));
		}

		Frame.Show.BafflesDown = FMath::Clamp(HeightAt(BafflesLine) / BaffleHeight(), 0.0, 1.0);
	}
}
