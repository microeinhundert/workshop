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

		/**
		 * What it takes each time the drawing is bent: the texel and its four neighbours each ask where they are.
		 */
		constexpr double BendSteps = 180.0;

		/**
		 * The most texels a bent one spans.
		 */
		constexpr double MostStretch = 8.0;

		/**
		 * How many samples a texel takes across, at most so many, where it is so wide in the drawing's space.
		 */
		int32 SamplesOver(const double Wide, const double Near, const int32 Most)
		{
			return FMath::FloorToInt32(FMath::Min(StageDrawingDisc * Wide / Near, Most - 1.0)) + 1;
		}
	}

	int32 SamplesAt(const double Near, const double Scale)
	{
		return SamplesOver(Texel / FMath::Max(Scale, 1e-6), Near, StageDrawingSamples);
	}

	int32 MostIn(const double Near)
	{
		return FMath::FloorToInt32((MostPictures * PictureSteps - PointSteps) / FMath::Square(SamplesAt(Near, 1.0)));
	}

	int32 PicturesAt(const FSvgDrawing& Drawing, const FUse& Use)
	{
		const FSvgCost& Cost = Drawing.Cost;
		const double Sample = Cost.StepsInCell + (Use.bHasOutline ? OutlineSteps * Cost.EdgesInReach : 0.0) + FadeSteps * FMath::Min(Use.Fades, Cost.FadesInCell);

		// The light is laid on each part in turn, which takes as long again as a look at the parts does.
		const double Glow = Use.bHasGlow ? FieldSteps + LightSteps * Cost.SegmentsInReach + Sample : 0.0;
		const double Near = Drawing.Whole.Near;
		const double Wide = Texel / FMath::Max(Use.Scale, 1e-6);
		const FBend& Bend = Use.Bend;
		const bool bShowsBlocks = Bend.Block > 0.0;
		const int32 Samples = bShowsBlocks ? SamplesOver(FMath::Max(Bend.Block, Wide), Near, StageDrawingBlockSamples) : SamplesOver(FMath::Min(Bend.Stretch, MostStretch) * Wide, Near, StageDrawingSamples);
		const double Bends = bShowsBlocks ? 0.0 : BendSteps * Bend.Times;

		return FMath::CeilToInt32((PointSteps + Bends + FMath::Square(Samples) * Sample + Glow) / PictureSteps);
	}
}
