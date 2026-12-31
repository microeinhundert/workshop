#pragma once

#include "CoreMinimal.h"

#include "Stage/Between.h"
#include "Stage/PhaserClock.h"

/**
 * Where a phaser stands at a moment: a pure function of its clock,
 * so a jump of the transport lands it where playing there would have.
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
	 * Which two steps a phaser stands between at a moment, for a place that runs behind the clock by a delay,
	 * passes. The phaser has a step. One that sounds step on stands on one step, with no way over to it.
	 */
	template <typename TPhaser> FBetween At(const TPhaser& Phaser, const FPhaserClock& Clock, const double Delay)
	{
		if (Clock.Steps)
		{
			const int32 Count = Phaser.Steps.Num();
			const int32 Stepped = (*Clock.Steps - FMath::FloorToInt32(Delay * Count + 0.5)) % Count;
			const int32 On = Stepped < 0 ? Stepped + Count : Stepped;

			return {.From = On, .To = On, .Share = 1.0};
		}

		const double Turns = Clock.Beat / Phaser.Beats - Delay;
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
