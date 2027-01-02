#include "Stage/FlickerLimit.h"

#include "Algo/AnyOf.h"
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

	void FFlickerLimit::Play(const FStep& Step, const TConstArrayView<FSource> Asked, FFlashWitness* const Witness)
	{
		Seconds += Step.WorldSeconds;
		Sources.SetNum(Asked.Num());
		Lights.SetNum(Asked.Num());

		for (int32 Index = 0; Index < Asked.Num(); ++Index)
		{
			Lights[Index] = LightOf(Sources[Index], Asked[Index]);

			if (Asked[Index].Swell)
			{
				Lights[Index] = FMath::Min(Lights[Index], Sources[Index].Light);
			}
		}

		// What is held back only takes light away, so what was let pass before stays so.
		FSums Sums = Sum(Step, Asked);
		bool bIsNew = false;

		for (const FCounted& Of : Counted)
		{
			const FFlashCount::FMoment Moment = Sums.SumOf(Of);

			if (!Of.Flashes.Refuses(Moment))
			{
				continue;
			}

			if (HoldBack(Of, Asked, Witness))
			{
				bIsNew = true;
				NoteTooSoon(Of.Groups, Of.Flashes.TooSoonFor(Moment), Witness);
			}

			Sums = Sum(Step, Asked);
		}

		bIsNew |= LayOnSwelling(Step, Asked, Witness);
		Sums = Sum(Step, Asked);
		Count += bIsNew ? 1 : 0;

		for (FCounted& Of : Counted)
		{
			const TOptional<double> Before = Of.Flashes.LastBegun();
			Of.Flashes.Take(Sums.SumOf(Of));

			if (const TOptional<double> Last = Of.Flashes.LastBegun(); Witness && Last != Before)
			{
				Witness->Begun.Add({.Groups = Of.Groups, .Seconds = *Last});
			}
		}

		for (int32 Index = 0; Index < Asked.Num(); ++Index)
		{
			FPlayed& Source = Sources[Index];

			if (Witness && Lights[Index] > Source.Light)
			{
				Witness->Passed.Add({.Source = Index, .Before = Source.Light, .Light = Lights[Index]});
			}

			Source.Light = Lights[Index];
			Source.Share = Source.LeftOut ? 0.0 : 1.0;

			if (Asked[Index].Light > 0.0)
			{
				Source.Share = Source.Light / Asked[Index].Light;
			}
		}
	}

	bool FFlickerLimit::GoesOnLike(const FFlickerLimit& Other) const
	{
		if (Seconds != Other.Seconds || Sources != Other.Sources)
		{
			return false;
		}

		for (int32 Index = 0; Index < Counted.Num(); ++Index)
		{
			if (!Counted[Index].Flashes.GoesOnLike(Other.Counted[Index].Flashes, Seconds))
			{
				return false;
			}
		}

		return true;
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

	void FFlickerLimit::NoteTooSoon(const uint32 Groups, const TConstArrayView<double> Flashes, FFlashWitness* const Witness)
	{
		if (!Witness)
		{
			return;
		}

		for (const double Began : Flashes)
		{
			Witness->TooSoonAfter.Add({.Groups = Groups, .Seconds = Began});
		}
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
		if (Source.LeftOut && (!Asked.BeganAt || !FMath::IsNearlyZero(*Source.LeftOut - *Asked.BeganAt, SameMoment)))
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

			// What swells began before it is bright enough for a flash, which so begins with the step that it is in.
			if (Asked[Index].BeganAt && !Asked[Index].Swell && Lights[Index] > Sources[Index].Light)
			{
				const double SinceBegan = (Step.DeviceSeconds - *Asked[Index].BeganAt) / FMath::Max(Step.DeviceSpeed, UE_SMALL_NUMBER);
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

	bool FFlickerLimit::LayOnSwelling(const FStep& Step, const TConstArrayView<FSource> Asked, FFlashWitness* const Witness)
	{
		bool bAny = false;

		for (int32 Index = 0; Index < Asked.Num(); ++Index)
		{
			if (!Asked[Index].Swell || Sources[Index].LeftOut)
			{
				continue;
			}

			const FSwell& Swell = *Asked[Index].Swell;
			Lights[Index] = Asked[Index].Light;
			const FSums Now = Sum(Step, Asked);

			const bool bIsRefused = Algo::AnyOf(Counted, [this, &Step, &Now, &Swell, &Source = Asked[Index], Witness](const FCounted& Of) {
				if (!Of.Holds(Source.Group))
				{
					return false;
				}

				FFlashCount::FMoment Moment = Now.SumOf(Of);

				if (Of.Flashes.Refuses(Moment))
				{
					NoteTooSoon(Of.Groups, Of.Flashes.TooSoonFor(Moment), Witness);

					return true;
				}

				// What goes out in this step ends its flash first: what swells on from there is another.
				FFlashCount Flashes = Of.Flashes;
				Flashes.Take(Moment);

				// The step that it is bright enough in is the one its flash will be counted from.
				const double Until = Swell.Seconds / FMath::Max(Step.DeviceSpeed, UE_SMALL_NUMBER);
				const double Steps = FMath::CeilToDouble(Until / FMath::Max(Step.WorldSeconds, UE_SMALL_NUMBER) - UE_KINDA_SMALL_NUMBER);
				Moment.Light += Swell.Light - Source.Light;
				Moment.Seconds = Seconds + FMath::Max(Until, Steps * Step.WorldSeconds);
				Moment.Beginning = Moment.Seconds;

				if (!Flashes.Refuses(Moment))
				{
					return false;
				}

				NoteTooSoon(Of.Groups, Flashes.TooSoonFor(Moment), Witness);

				return true;
			});

			if (bIsRefused)
			{
				if (Witness)
				{
					Witness->LeftOut.Add({.Source = Index, .Before = Sources[Index].Light, .Light = Swell.Light});
				}

				Lights[Index] = 0.0;
				Sources[Index].LeftOut = Asked[Index].BeganAt;
			}

			bAny |= bIsRefused;
		}

		return bAny;
	}

	bool FFlickerLimit::HoldBack(const FCounted& Of, const TConstArrayView<FSource> Asked, FFlashWitness* const Witness)
	{
		bool bIsNew = false;

		for (int32 Index = 0; Index < Asked.Num(); ++Index)
		{
			FPlayed& Source = Sources[Index];

			if (!Of.Holds(Asked[Index].Group) || Lights[Index] <= Source.Light)
			{
				continue;
			}

			if (Witness && !Source.WaitsAt)
			{
				Witness->LeftOut.Add({.Source = Index, .Before = Source.Light, .Light = Lights[Index]});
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
