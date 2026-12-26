#include "Svg/SvgCost.h"

namespace Perihelion::SvgCost
{
	namespace
	{
		using namespace ScreenText;

		/**
		 * How wide a texel of the screens is, in halves of the picture's height.
		 */
		constexpr double Texel = 0.0054;

		/**
		 * What a texel takes before it reads a cell.
		 */
		constexpr double PointSteps = 300.0;

		/**
		 * What a surface's edge takes that is drawn as a line.
		 */
		constexpr double OutlineSteps = 46.0;

		/**
		 * What the glow takes from the field.
		 */
		constexpr double FieldSteps = 300.0;

		/**
		 * What a segment takes that lights a texel close by it.
		 */
		constexpr double LightSteps = 18.0;
	}

	int32 SamplesAt(const double Near, const double Scale)
	{
		return FMath::FloorToInt32(FMath::Min(StageDrawingDisc * Texel / FMath::Max(Scale, 1e-6) / Near, StageDrawingSamples - 1.0)) + 1;
	}

	int32 MostIn(const double Near)
	{
		return FMath::FloorToInt32((MostPictures * PictureSteps - PointSteps) / FMath::Square(SamplesAt(Near, 1.0)));
	}

	int32 PicturesAt(const FSvgDrawing& Drawing, const double Scale, const bool bHasOutline, const bool bHasGlow)
	{
		const FSvgCost& Cost = Drawing.Cost;
		const double Sample = Cost.StepsInCell + (bHasOutline ? OutlineSteps * Cost.EdgesInReach : 0.0);

		// The light is laid on each part in turn, which takes as long again as a look at the parts does.
		const double Glow = bHasGlow ? FieldSteps + LightSteps * Cost.SegmentsInReach + Sample : 0.0;

		return FMath::CeilToInt32((PointSteps + FMath::Square(SamplesAt(Drawing.Whole.Near, Scale)) * Sample + Glow) / PictureSteps);
	}
}
