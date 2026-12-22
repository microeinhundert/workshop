#include "SmoothedMotion.h"

#include "Algo/AllOf.h"

namespace Perihelion::Mechanics
{
	FSmoothedMotion::FSmoothedMotion(const double Position) : Leading{.Position = Position, .Velocity = 0.0}, Legs(InPlace, FLeg{.Start = Leading, .Target = Position, .Limits = FLimits(), .Area = Position * StepSeconds})
	{
	}

	void FSmoothedMotion::Step(const double Target, const FLimits& Limits)
	{
		const FSpan Moved = Travel(Leading, Target, Limits, StepSeconds);

		Legs[Oldest] = {.Start = Leading, .Target = Target, .Limits = Limits, .Area = Moved.Area};
		Oldest = (Oldest + 1) % WindowSteps;
		Leading = Moved.End;
	}

	FMotion FSmoothedMotion::After(const double Target, const FLimits& Limits, const double Seconds) const
	{
		// At rest the average is the target itself; summed, it would miss it by a rounding.
		if (IsRestingOn(Target))
		{
			return Leading;
		}

		// The window reaches from a part of the oldest step to the same part of the step under way.
		const FLeg& Leaving = Legs[Oldest];
		const FSpan Entered = Travel(Leading, Target, Limits, Seconds);
		const FSpan Left = Travel(Leaving.Start, Leaving.Target, Leaving.Limits, Seconds);
		double Area = Entered.Area - Left.Area;

		for (const FLeg& Leg : Legs)
		{
			Area += Leg.Area;
		}

		return {.Position = Area / WindowSeconds, .Velocity = (Entered.End.Position - Left.End.Position) / WindowSeconds};
	}

	bool FSmoothedMotion::IsRestingOn(const double Target) const
	{
		/**
		 * Whether a motion stands on the target.
		 */
		const auto RestsThere = [Target](const FMotion& Motion) {
			return Motion.Position == Target && Motion.Velocity == 0.0;
		};

		return RestsThere(Leading) && Algo::AllOf(Legs, [&RestsThere](const FLeg& Leg) {
			return RestsThere(Leg.Start);
		});
	}

	double FSmoothedMotion::TravelSeconds(const double Distance, const FLimits& Limits)
	{
		return Mechanics::TravelSeconds(Distance, Limits) + WindowSeconds;
	}
}
