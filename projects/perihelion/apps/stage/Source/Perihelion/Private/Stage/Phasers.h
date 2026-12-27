#pragma once

#include "CoreMinimal.h"

#include "Stage/Between.h"

/**
 * Where a phaser stands at a moment: a pure function of the show's beat, so a jump of the transport lands it where
 * playing there would have.
 */
namespace Perihelion::Phasers
{
	/**
	 * How far along a step a phaser of numbers or colours is in going over to it, 0 to 1, a share of the step in.
	 */
	template <typename TStep> double GoneOver(const TStep& Step, const double In)
	{
		if constexpr (requires { Step.Transition; })
		{
			return Step.Transition > 0.0 ? FMath::Min(In / Step.Transition, 1.0) : 1.0;
		}

		return 1.0;
	}

	/**
	 * Which two steps a phaser stands between at a beat of the show, for a place that runs behind the clock by a delay,
	 * passes. The phaser has a step.
	 */
	template <typename TPhaser> FBetween At(const TPhaser& Phaser, const double Beat, const double Delay)
	{
		const double Turns = Beat / Phaser.Beats - Delay;
		double Whole = 0.0;

		for (const auto& Step : Phaser.Steps)
		{
			Whole += Step.Width;
		}

		const int32 Last = Phaser.Steps.Num() - 1;
		double In = (Turns - FMath::FloorToDouble(Turns)) * Whole;
		int32 Current = 0;

		while (Current < Last && In >= Phaser.Steps[Current].Width)
		{
			In -= Phaser.Steps[Current].Width;
			++Current;
		}

		return {.From = Current > 0 ? Current - 1 : Last, .To = Current, .Share = GoneOver(Phaser.Steps[Current], In / Phaser.Steps[Current].Width)};
	}
}
