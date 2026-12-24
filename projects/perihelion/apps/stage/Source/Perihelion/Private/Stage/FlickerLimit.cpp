#include "Stage/FlickerLimit.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * How close two readings of a clock are the same moment, seconds.
		 */
		constexpr double SameMoment = 1e-4;

		/**
		 * The span the most flashes of `FlashLimits::MostInFiveSeconds` are counted over.
		 */
		constexpr double FiveSeconds = 5.0;
	}

	void FFlickerLimit::Play(const FStep& Step, const TConstArrayView<FSource> Asked)
	{
		Seconds += Step.WorldSeconds;
		Sources.SetNum(Asked.Num());
		Lights.SetNum(Asked.Num());

		for (int32 Index = 0; Index < Asked.Num(); ++Index)
		{
			Lights[Index] = LightOf(Sources[Index], Asked[Index]);
		}

		const bool bJumps = Room() - LastLight >= Swing;

		// A room that has brightened to stay is in its flash until it falls, so one that jumps higher from there
		// flashes from the jump on: what follows is counted from it. The second step of one jump belongs to the first.
		if (Peak && bJumps && !bJumped)
		{
			Begun.Last() = BeginningOf(Step, Asked);
		}

		// The room as it is first seen is what every rise is measured from.
		if (!Peak && !Recent.IsEmpty())
		{
			// A step longer than a rise counts is still measured from the one before it.
			while (Recent.Num() > 1 && Seconds - Recent[0].Seconds > FlashLimits::LeastSeconds)
			{
				Recent.RemoveAt(0, EAllowShrinking::No);
			}

			double Lowest = Recent[0].Light;

			for (const FMoment& Moment : Recent)
			{
				Lowest = FMath::Min(Lowest, Moment.Light);
			}

			if (Room() - Lowest >= Swing)
			{
				const double Beginning = BeginningOf(Step, Asked);

				if (MayBeginAt(Beginning))
				{
					Begun.Add(Beginning);
					Begun.RemoveAt(0, FMath::Max(Begun.Num() - FlashLimits::MostInFiveSeconds, 0));
					Peak = Room();
				}
				else
				{
					HoldBack(Asked);
				}
			}
		}

		for (int32 Index = 0; Index < Asked.Num(); ++Index)
		{
			FPlayed& Source = Sources[Index];
			Source.Light = Lights[Index];
			Source.Share = Asked[Index].Light > 0.0 ? Source.Light / Asked[Index].Light : (Source.LeftOut ? 0.0 : 1.0);
		}

		const double Light = Room();
		bJumped = Light - LastLight >= Swing;
		LastLight = Light;

		if (Peak && Light <= *Peak - Swing)
		{
			Peak.Reset();
			Recent.Reset();
		}

		if (Peak)
		{
			Peak = FMath::Max(*Peak, Light);
		}
		else
		{
			Recent.Add({.Seconds = Seconds, .Light = Light});
		}
	}

	double FFlickerLimit::Passed(const int32 Source) const
	{
		return Sources.IsValidIndex(Source) ? Sources[Source].Share : 1.0;
	}

	void FFlickerLimit::OnClockSet()
	{
		for (FPlayed& Source : Sources)
		{
			Source.LeftOut.Reset();
		}
	}

	int32 FFlickerLimit::HeldBack() const
	{
		return Count;
	}

	double FFlickerLimit::LightOf(FPlayed& Source, const FSource& Asked)
	{
		if (Source.LeftOut && (!Asked.BeganAt || !FMath::IsNearlyEqual(*Source.LeftOut, *Asked.BeganAt, SameMoment)))
		{
			Source.LeftOut.Reset();
		}

		if (Source.WaitsAt && (Asked.BeganAt || Asked.Light <= *Source.WaitsAt))
		{
			Source.WaitsAt.Reset();
		}

		return Source.LeftOut ? 0.0 : Asked.Light;
	}

	bool FFlickerLimit::MayBeginAt(const double Beginning) const
	{
		if (Begun.IsEmpty())
		{
			return true;
		}

		const bool bIsApart = Beginning - Begun.Last() >= FlashLimits::LeastSeconds - SameMoment;
		const bool bIsFew = Begun.Num() < FlashLimits::MostInFiveSeconds || Beginning - Begun[0] >= FiveSeconds - SameMoment;

		return bIsApart && bIsFew;
	}

	double FFlickerLimit::BeginningOf(const FStep& Step, const TConstArrayView<FSource> Asked) const
	{
		double Beginning = Seconds;

		for (int32 Index = 0; Index < Asked.Num(); ++Index)
		{
			if (Asked[Index].BeganAt && Lights[Index] > Sources[Index].Light)
			{
				const double SinceBegan = (Step.DeviceSeconds - *Asked[Index].BeganAt) / FMath::Max(Step.DeviceSpeed, UE_SMALL_NUMBER);
				Beginning = FMath::Min(Beginning, Seconds - FMath::Clamp(SinceBegan, 0.0, Step.WorldSeconds));
			}
		}

		return Beginning;
	}

	void FFlickerLimit::HoldBack(const TConstArrayView<FSource> Asked)
	{
		bool bIsNew = false;

		for (int32 Index = 0; Index < Asked.Num(); ++Index)
		{
			FPlayed& Source = Sources[Index];

			if (Lights[Index] <= Source.Light)
			{
				continue;
			}

			if (Asked[Index].BeganAt)
			{
				bIsNew = true;
				Source.LeftOut = Asked[Index].BeganAt;
				Lights[Index] = 0.0;
			}
			else
			{
				bIsNew |= !Source.WaitsAt.IsSet();
				Source.WaitsAt = Source.Light;
				Lights[Index] = Source.Light;
			}
		}

		Count += bIsNew ? 1 : 0;
	}

	double FFlickerLimit::Room() const
	{
		double Light = 0.0;

		for (const double Source : Lights)
		{
			Light += Source;
		}

		return Light;
	}
}
