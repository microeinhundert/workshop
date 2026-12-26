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
		 * The span the most flashes of `FlashLimits::MostInFiveSeconds` are counted over.
		 */
		constexpr double FiveSeconds = 5.0;
	}

	bool FFlashCount::Refuses(const FMoment& Moment) const
	{
		if (Begun.IsEmpty() || !Begins(Moment))
		{
			return false;
		}

		const bool bIsApart = Moment.Beginning - Begun.Last() >= FlashLimits::LeastSeconds - SameMoment;
		const bool bIsFew = Begun.Num() < FlashLimits::MostInFiveSeconds || Moment.Beginning - Begun[0] >= FiveSeconds - SameMoment;

		return !bIsApart || !bIsFew;
	}

	void FFlashCount::Take(const FMoment& Moment)
	{
		const bool bJumps = Moment.Light - Last >= Swing;

		if (Peak)
		{
			// A light that has brightened to stay is in its flash until it falls, so one that jumps higher from there
			// flashes from the jump on: what follows is counted from it. The second step of one jump belongs to the
			// first.
			if (bJumps && !bJumped)
			{
				Begun.Last() = Moment.Beginning;
			}

			Peak = FMath::Max(*Peak, Moment.Light);
		}
		else if (Begins(Moment))
		{
			Begun.Add(Moment.Beginning);
			Begun.RemoveAt(0, FMath::Max(Begun.Num() - FlashLimits::MostInFiveSeconds, 0));
			Peak = Moment.Light;
		}

		bJumped = bJumps;
		Last = Moment.Light;

		if (Peak && Moment.Light <= *Peak - Swing)
		{
			Peak.Reset();
			Recent.Reset();
		}

		if (!Peak)
		{
			while (!Recent.IsEmpty() && Moment.Seconds - Recent[0].Seconds > FlashLimits::LeastSeconds)
			{
				Recent.RemoveAt(0, EAllowShrinking::No);
			}

			Recent.Add({.Seconds = Moment.Seconds, .Light = Moment.Light});
		}
	}

	bool FFlashCount::Begins(const FMoment& Moment) const
	{
		if (Peak || Recent.IsEmpty())
		{
			return false;
		}

		// A step longer than a rise counts is still measured from the one before it.
		double Lowest = Recent.Last().Light;

		for (const FEarlier& Earlier : Recent)
		{
			Lowest = Moment.Seconds - Earlier.Seconds <= FlashLimits::LeastSeconds ? FMath::Min(Lowest, Earlier.Light) : Lowest;
		}

		return Moment.Light - Lowest >= Swing;
	}
}
