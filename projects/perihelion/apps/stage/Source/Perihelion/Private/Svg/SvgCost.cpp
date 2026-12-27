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
		 * What an element takes that fades as one: it is drawn by itself and then laid over what is beneath it.
		 */
		constexpr double FadeSteps = 60.0;

		/**
		 * What the glow takes from the field.
		 */
		constexpr double FieldSteps = 300.0;

		/**
		 * What a segment takes that lights a texel close by it.
		 */
		constexpr double LightSteps = 18.0;

		/**
		 * What an effect takes that bends the drawing: the texel and its four neighbours each ask where they are.
		 */
		constexpr double BendSteps = 180.0;

		/**
		 * The most texels a bent one spans.
		 */
		constexpr double MostStretch = 8.0;

		/**
		 * How much a warp stretches a texel at most at 19 of 20 places, for each time its shift is as long as its
		 * waves.
		 */
		constexpr double WarpStretch = 0.9;

		/**
		 * How much a twirl stretches a texel where it does so most, for each radian it turns.
		 */
		constexpr double TwirlStretch = 0.75;

		/**
		 * How many samples a texel takes across, at most so many, where it is so wide in the drawing's space.
		 */
		int32 SamplesOver(const double Wide, const double Near, const int32 Most)
		{
			return FMath::FloorToInt32(FMath::Min(StageDrawingDisc * Wide / Near, Most - 1.0)) + 1;
		}

		/**
		 * How many times as wide an effect makes a texel, 1 for one that bends nothing.
		 */
		double StretchOf(const FScreenEffect& Effect)
		{
			switch (Effect.Kind)
			{
				case EScreenEffect::Warp:
					return 1.0 + WarpStretch * Effect.Wet * Effect.Amount / FMath::Max(Effect.Size, 0.05);
				case EScreenEffect::Twirl:
					return 1.0 + TwirlStretch * Effect.Wet * FMath::DegreesToRadians(FMath::Abs(Effect.Amount));
				default:
					return 1.0;
			}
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
		double Stretch = 1.0;
		double Bends = 0.0;

		for (const FScreenEffect& Effect : Use.Effects)
		{
			if (Effect.Kind == EScreenEffect::Pixelate && Effect.Wet > 0.0)
			{
				// A texel shows its whole block, whatever else bends the drawing.
				const int32 Samples = SamplesOver(FMath::Max(Effect.Wet * Effect.Size, Wide), Near, StageDrawingBlockSamples);

				return FMath::CeilToInt32((PointSteps + FMath::Square(Samples) * Sample + Glow) / PictureSteps);
			}

			const double Bent = StretchOf(Effect);
			Stretch *= Bent;
			Bends += Bent > 1.0 ? BendSteps : 0.0;
		}

		const int32 Samples = SamplesOver(FMath::Min(Stretch, MostStretch) * Wide, Near, StageDrawingSamples);

		return FMath::CeilToInt32((PointSteps + Bends + FMath::Square(Samples) * Sample + Glow) / PictureSteps);
	}
}
