#include "Score/OpeningHeart.h"

namespace Perihelion::Opening
{
	namespace
	{
		/**
		 * How many beats a stroke's light lasts: by then a hundred-thousandth of it is left.
		 */
		constexpr double StrokeBeats = 4.0;

		/**
		 * The strokes.
		 */
		constexpr FStroke Beaten[] = {
			{0.0, 1.0},
			{0.5, 0.7},
			{2.0, 1.0},
			{2.5, 0.7},
			{4.0, 1.0},
			{4.5, 0.7},
			{6.0, 1.0},
			{6.5, 0.7},
			{8.0, 0.83},
			{8.5, 0.581},
			{10.0, 0.8},
			{10.5, 0.56},
			{12.0, 0.77},
			{12.5, 0.539},
			{14.0, 0.74},
			{14.5, 0.518},
			{16.0, 0.71},
			{16.5, 0.497},
			{18.0, 0.68},
			{18.5, 0.476},
			{20.5, 0.7},
			{21.0, 0.49},
			{23.2, 0.55},
			{23.7, 0.385},
			{25.8, 0.42},
			{26.3, 0.29},
			{28.4, 0.28},
			{28.9, 0.196},
			{44.0, 0.45},
			{44.5, 0.315},
			{46.0, 0.6},
			{46.5, 0.42},
			{48.0, 0.75},
			{48.5, 0.525},
			{50.0, 0.9},
			{50.5, 0.63},
			{52.0, 0.9},
			{53.0, 1.0},
			{54.0, 1.1},
		};
	}

	TConstArrayView<FStroke> Strokes()
	{
		return Beaten;
	}

	double HeartAt(const double Beat)
	{
		double Light = 0.0;

		for (const FStroke& Stroke : Beaten)
		{
			if (const double Since = Beat - Stroke.Beat; Since > 0.0 && Since < StrokeBeats)
			{
				Light += Stroke.Strength * 1.9 * FMath::Exp(-3.2 * Since) * (1.0 - FMath::Exp(-10.0 * Since));
			}
		}

		return Light;
	}

	double SwellAt(const double Beat)
	{
		double Light = 0.0;

		for (const FStroke& Stroke : Beaten)
		{
			if (const double Since = Beat - Stroke.Beat; Since > 0.0 && Since < StrokeBeats)
			{
				// The stronger of them, not their sum: the second of a pair takes over where the first has sunk to it.
				Light = FMath::Max(Light, Stroke.Strength * FMath::Exp(-1.2 * Since) * (1.0 - FMath::Exp(-10.0 * Since)));
			}
		}

		return Light;
	}

	double CarriedAt(const double Beat)
	{
		double Carried = 0.0;

		for (const FStroke& Stroke : Beaten)
		{
			if (const double Since = Beat - Stroke.Beat; Since > 0.0)
			{
				Carried += Stroke.Strength * (1.0 - FMath::Exp(-6.0 * Since));
			}
		}

		return Carried;
	}
}
