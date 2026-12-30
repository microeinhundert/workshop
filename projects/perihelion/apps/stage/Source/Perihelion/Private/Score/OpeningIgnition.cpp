#include "Score/OpeningIgnition.h"

#include "CoreMinimal.h"

#include "Score/Opening.h"
#include "Score/OpeningHeart.h"
#include "Score/OpeningPanels.h"

namespace Perihelion::Opening
{
	namespace
	{
		/**
		 * How much further a stroke of full strength drives the fire, a share of the whole way.
		 */
		constexpr double StrokeDrives = 0.042;

		/**
		 * How long a screen beside the wall takes to catch, beats: a quarter of a second.
		 */
		constexpr double KindlingBeats = 0.55;

		/**
		 * How long the edge takes to die away on it, beats.
		 */
		constexpr double DyingBeats = 1.85;

		/**
		 * How much of the ignition's time has gone at a beat, 0 to 1.
		 */
		double GoneAt(const double Beat)
		{
			return FMath::Clamp((Beat - IgnitionBeat) / (IgnitedBeat - IgnitionBeat), 0.0, 1.0);
		}

		/**
		 * The beat a rank's turn comes on.
		 */
		double TurnOf(const double Rank)
		{
			return SkinBeat + PanelDelays::SkinCutBeats * Rank;
		}
	}

	double SpreadAt(const double Beat)
	{
		const double Gone = GoneAt(Beat);
		double Driven = 0.0;

		for (const FStroke& Stroke : Strokes())
		{
			if (const double Since = Beat - Stroke.Beat; Stroke.Beat > IgnitionBeat && Since > 0.0)
			{
				Driven += Stroke.Strength * (1.0 - FMath::Exp(-Since / 0.08)) * FMath::Exp(-Since / 0.9);
			}
		}

		return FMath::Min(0.975 * FMath::Pow(Gone, 1.5) + StrokeDrives * Driven * FMath::SmoothStep(0.0, 0.1, Gone), 1.0);
	}

	double SkinBeatAt(const double Beat)
	{
		if (Beat >= IgnitedBeat)
		{
			return Beat;
		}

		// The power whose curve meets the beat's own pace at the end.
		constexpr double Left = IgnitedBeat - SkinBeat;

		return SkinBeat + Left * FMath::Pow(GoneAt(Beat), (IgnitedBeat - IgnitionBeat) / Left);
	}

	double KindledAt(const double Rank, const double Beat)
	{
		return FMath::SmoothStep(0.0, KindlingBeats, Beat - TurnOf(Rank));
	}

	double EdgeLeftAt(const double Rank, const double Beat)
	{
		return 1.0 - FMath::SmoothStep(0.0, DyingBeats, Beat - TurnOf(Rank));
	}
}
