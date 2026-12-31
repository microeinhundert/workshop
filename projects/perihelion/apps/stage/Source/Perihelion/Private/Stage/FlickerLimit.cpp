#include "Stage/FlickerLimit.h"

#include "Algo/StableSort.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * How close two readings of a clock are the same moment, seconds.
		 */
		constexpr double SameMoment = 1e-4;
	}

	bool FFlickerLimit::FCounted::Holds(const TOptional<int32>& Group) const
	{
		return Groups == 0 || (Group && (Groups >> *Group & 1U) != 0);
	}

	FFlashCount::FMoment FFlickerLimit::FSums::SumOf(const FCounted& Of) const
	{
		if (Of.Groups == 0)
		{
			return Room;
		}

		FFlashCount::FMoment Sum{.Seconds = Room.Seconds, .Beginning = Room.Seconds};

		for (int32 Group = 0; Group < GroupCount; ++Group)
		{
			if (Of.Holds(Group))
			{
				Sum.Light += Groups[Group].Light;
				Sum.Beginning = FMath::Min(Sum.Beginning, Groups[Group].Beginning);
			}
		}

		return Sum;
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

		// What is held back only takes light away, so what was let pass before stays so.
		FSums Sums = Sum(Step, Asked);
		bool bIsNew = false;

		for (const FCounted& Of : Counted)
		{
			if (Of.Flashes.Refuses(Sums.SumOf(Of)))
			{
				bIsNew |= HoldBack(Of, Asked);
				Sums = Sum(Step, Asked);
			}
		}

		Count += bIsNew ? 1 : 0;

		for (FCounted& Of : Counted)
		{
			Of.Flashes.Take(Sums.SumOf(Of));
		}

		for (int32 Index = 0; Index < Asked.Num(); ++Index)
		{
			FPlayed& Source = Sources[Index];
			Source.Light = Lights[Index];
			Source.Share = Source.LeftOut ? 0.0 : 1.0;

			if (Asked[Index].Light > 0.0)
			{
				Source.Share = Source.Light / Asked[Index].Light;
			}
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

	TStaticArray<FFlickerLimit::FCounted, 1 << FFlickerLimit::GroupCount> FFlickerLimit::Combinations()
	{
		TStaticArray<FCounted, 1 << GroupCount> Made;

		for (int32 Place = 0; Place < Made.Num(); ++Place)
		{
			Made[Place].Groups = static_cast<uint32>(Place + 1) % Made.Num();
		}

		Algo::StableSortBy(Made, [](const FCounted& Of) {
			return Of.Groups == 0 ? GroupCount + 1 : FMath::CountBits(Of.Groups);
		});

		return Made;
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

	FFlickerLimit::FSums FFlickerLimit::Sum(const FStep& Step, const TConstArrayView<FSource> Asked) const
	{
		const FFlashCount::FMoment Dark{.Seconds = Seconds, .Beginning = Seconds};
		FSums Sums{.Room = Dark, .Groups = TStaticArray<FFlashCount::FMoment, GroupCount>(InPlace, Dark)};

		for (int32 Index = 0; Index < Asked.Num(); ++Index)
		{
			double Beginning = Seconds;

			if (Asked[Index].BeganAt && Lights[Index] > Sources[Index].Light)
			{
				const double SinceBegan = (Step.DeviceSeconds.Value - *Asked[Index].BeganAt) / FMath::Max(Step.DeviceSpeed, UE_SMALL_NUMBER);
				Beginning = Seconds - FMath::Clamp(SinceBegan, 0.0, Step.WorldSeconds);
			}

			Sums.Room.Light += Lights[Index];
			Sums.Room.Beginning = FMath::Min(Sums.Room.Beginning, Beginning);

			if (Asked[Index].Group)
			{
				FFlashCount::FMoment& Group = Sums.Groups[*Asked[Index].Group];
				Group.Light += Lights[Index];
				Group.Beginning = FMath::Min(Group.Beginning, Beginning);
			}
		}

		return Sums;
	}

	bool FFlickerLimit::HoldBack(const FCounted& Of, const TConstArrayView<FSource> Asked)
	{
		bool bIsNew = false;

		for (int32 Index = 0; Index < Asked.Num(); ++Index)
		{
			FPlayed& Source = Sources[Index];

			if (!Of.Holds(Asked[Index].Group) || Lights[Index] <= Source.Light)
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

		return bIsNew;
	}
}
