#include "Stage/FlashCount.h"

#include "Flash.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * How close two readings of a clock are the same moment, seconds.
		 */
		constexpr double SameMoment = 1e-4;

		/**
		 * How close two sums of the same lights are the same light.
		 */
		constexpr double SameLight = 1e-6;

		/**
		 * The span the most flashes of `FlashLimits::MostInFiveSeconds` are counted over.
		 */
		constexpr double FiveSeconds = 5.0;
	}

	bool FFlashCount::Refuses(const FMoment& Moment) const
	{
		return Begins(Moment) && (!IsApart(Moment) || !IsFew(Moment));
	}

	TOptional<double> FFlashCount::LastBegun() const
	{
		return Begun.IsEmpty() ? TOptional<double>() : Begun.Last();
	}

	TArray<double> FFlashCount::TooSoonFor(const FMoment& Moment) const
	{
		if (!IsApart(Moment))
		{
			return {Begun.Last()};
		}

		return IsFew(Moment) ? TArray<double>() : Begun;
	}

	bool FFlashCount::GoesOnLike(const FFlashCount& Other, const double Now) const
	{
		/**
		 * Whether a flash that began then is still within the five seconds.
		 */
		const auto StillCounts = [Now](const double Seconds) {
			return Now - Seconds < FiveSeconds;
		};

		return Peak == Other.Peak && Foot == Other.Foot && Risen == Other.Risen && Recent == Other.Recent && Begun.FilterByPredicate(StillCounts) == Other.Begun.FilterByPredicate(StillCounts);
	}

	bool FFlashCount::IsApart(const FMoment& Moment) const
	{
		return Begun.IsEmpty() || Moment.Beginning - Begun.Last() >= FlashLimits::LeastSeconds - SameMoment;
	}

	bool FFlashCount::IsFew(const FMoment& Moment) const
	{
		return Begun.Num() < FlashLimits::MostInFiveSeconds || Moment.Beginning - Begun[0] >= FiveSeconds - SameMoment;
	}

	void FFlashCount::Take(const FMoment& Moment)
	{
		if (Recent.IsEmpty() || Moment.Light <= Recent.Last().Light + SameLight)
		{
			Foot = Moment.Light;
			Risen.Reset();
		}
		else if (!Risen && Moment.Light - Foot >= Swing)
		{
			Risen = Moment;
		}

		if (Peak && Moment.Light > *Peak + SameLight)
		{
			Peak = Moment.Light;
			const bool bIsOneRise = Risen && Moment.Seconds - Risen->Seconds <= FlashLimits::LeastSeconds;

			// A light that has brightened to stay is in its flash until it falls. So where it brightens once
			// more before that, by another light or after a dip, what follows is counted from there on.
			if (const TOptional<double> Rose = bIsOneRise ? Risen->Beginning : LastRose(Moment))
			{
				Begun.Last() = FMath::Max(Begun.Last(), *Rose);
			}
		}
		else if (Begins(Moment))
		{
			Begun.Add(Moment.Beginning);
			Begun.RemoveAt(0, FMath::Max(Begun.Num() - FlashLimits::MostInFiveSeconds, 0));
			Peak = Moment.Light;
		}

		if (Peak && Moment.Light <= *Peak - Swing)
		{
			Peak.Reset();
			Recent.Reset();
		}

		while (!Recent.IsEmpty() && Moment.Seconds - Recent[0].Seconds > FlashLimits::LeastSeconds)
		{
			Recent.RemoveAt(0, EAllowShrinking::No);
		}

		Recent.Add(Moment);
	}

	bool FFlashCount::Begins(const FMoment& Moment) const
	{
		return !Peak && LastRose(Moment).IsSet();
	}

	TOptional<double> FFlashCount::LastRose(const FMoment& Moment) const
	{
		// A step longer than a rise counts is still measured from the one before it.
		const int32 From = Recent.FindLastByPredicate([this, &Moment](const FMoment& Earlier) {
			return Moment.Light - Earlier.Light >= Swing && (&Earlier == &Recent.Last() || Moment.Seconds - Earlier.Seconds <= FlashLimits::LeastSeconds);
		});

		if (From == INDEX_NONE)
		{
			return {};
		}

		for (int32 Index = From + 1; Index < Recent.Num(); ++Index)
		{
			if (Recent[Index].Light - Recent[From].Light >= Swing)
			{
				return Recent[Index].Beginning;
			}
		}

		return Moment.Beginning;
	}
}
