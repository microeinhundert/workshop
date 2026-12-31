#include "Stage/ScreenEffects.h"

namespace Perihelion
{
	namespace
	{
		using CommandRanges::FRange;

		/**
		 * A share.
		 */
		constexpr FRange Share{0.0, 1.0};

		/**
		 * A direction, or a turn of the colour wheel, degrees.
		 */
		constexpr FRange Turn{-360.0, 360.0};

		/**
		 * How many times as wide a warp makes a texel at most at 19 of 20 places:
		 * nine tenths as much again for each time its shift is as long as its waves.
		 */
		double StretchOfWarp(const FScreenEffect& Effect)
		{
			return 1.0 + 0.9 * Effect.Wet * Effect.Amount / FMath::Max(Effect.Size, 0.05);
		}

		/**
		 * How many times as wide a twirl makes a texel where it does so
		 * most: three quarters as much again for each radian it turns.
		 */
		double StretchOfTwirl(const FScreenEffect& Effect)
		{
			return 1.0 + 0.75 * Effect.Wet * FMath::DegreesToRadians(FMath::Abs(Effect.Amount));
		}

		/**
		 * The kinds, in the order of `EScreenEffect`.
		 */
		const FScreenEffectKind Kinds[] = {
			{.Plain = {.Kind = EScreenEffect::Pixelate, .Size = 0.1}, .Fields = {.Size = FRange{0.01, 1.0}}, .Cost = {.bShowsBlocks = true}, .bFitsMask = true},
			{.Plain = {.Kind = EScreenEffect::Twirl, .Amount = 90.0, .Size = 2.0}, .Fields = {.Amount = FRange{-720.0, 720.0}, .Size = FRange{0.05, 4.0}}, .Cost = {.Stretch = &StretchOfTwirl}, .bFitsMask = true},
			{.Plain = {.Kind = EScreenEffect::Warp, .Amount = 0.3, .Size = 0.5, .Beats = 16.0}, .Fields = {.Amount = FRange{0.0, 2.0}, .Size = FRange{0.05, 4.0}, .bHasSeed = true, .bHasBeats = true}, .Cost = {.Stretch = &StretchOfWarp}, .bFitsMask = true},
			{.Plain = {.Kind = EScreenEffect::Glitch, .Amount = 0.5, .Angle = 0.0, .Size = 0.1, .Beats = 4.0},
				.Fields = {.Amount = FRange{0.0, 4.0}, .Angle = Turn, .Size = FRange{0.01, 2.0}, .bHasSeed = true, .bHasBeats = true},
				.Cost = {.Parts = 3},
				.bFitsMask = true},
			{.Plain = {.Kind = EScreenEffect::ZoomPulse, .Amount = 0.2, .Beats = 1.0}, .Fields = {.Amount = FRange{0.0, 4.0}, .bHasBeats = true}, .bFitsMask = true},
			{.Plain = {.Kind = EScreenEffect::HueShift, .Amount = 180.0, .Beats = 0.0}, .Fields = {.Amount = Turn, .bHasBeats = true}},
			{.Plain = {.Kind = EScreenEffect::Threshold, .Amount = 0.5, .Size = 0.2}, .Fields = {.Amount = Share, .Size = Share}},
			{.Plain = {.Kind = EScreenEffect::Posterise, .Count = 4}, .Fields = {.Count = FRange{1.0, 64.0}}, .Cost = {.Places = 3}},
			{.Plain = {.Kind = EScreenEffect::Invert}},
			{.Plain = {.Kind = EScreenEffect::Strobe, .Amount = 0.25, .Size = 0.2, .Beats = 1.0}, .Fields = {.Amount = Share, .Size = Share, .bHasBeats = true}},
			{.Plain = {.Kind = EScreenEffect::Echo, .Amount = 0.5, .Size = 0.1, .Count = 3}, .Fields = {.Amount = Share, .Size = Share, .Count = FRange{2.0, 8.0}}, .Cost = {.bRepeats = true}, .bFitsMask = true},
			{.Plain = {.Kind = EScreenEffect::Split, .Angle = 0.0, .Size = 0.05}, .Fields = {.Angle = Turn, .Size = Share}, .Cost = {.Parts = 3}},
		};

		static_assert(UE_ARRAY_COUNT(Kinds) == static_cast<int32>(EScreenEffect::Count), "Every effect has its row.");
	}

	const FScreenEffectKind& FScreenEffectKind::Of(const EScreenEffect Kind)
	{
		return Kinds[static_cast<int32>(Kind)];
	}
}
