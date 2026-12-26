#include "Stage/ScreenEffectFields.h"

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
		 * What each kind reads, in the order of `EScreenEffect`.
		 */
		const FScreenEffectFields Fields[] = {
			{.Kind = EScreenEffect::Pixelate, .Size = FRange{0.01, 1.0}},
			{.Kind = EScreenEffect::Twirl, .Amount = FRange{-720.0, 720.0}, .Size = FRange{0.05, 4.0}},
			{.Kind = EScreenEffect::Warp, .Amount = FRange{0.0, 2.0}, .Size = FRange{0.05, 4.0}, .bHasSeed = true, .bHasBeats = true},
			{.Kind = EScreenEffect::Glitch, .Amount = FRange{0.0, 4.0}, .Angle = Turn, .Size = FRange{0.01, 2.0}, .bHasSeed = true, .bHasBeats = true},
			{.Kind = EScreenEffect::ZoomPulse, .Amount = FRange{0.0, 4.0}, .bHasBeats = true},
			{.Kind = EScreenEffect::HueShift, .Amount = Turn, .bHasBeats = true},
			{.Kind = EScreenEffect::Threshold, .Amount = Share, .Size = Share},
			{.Kind = EScreenEffect::Posterise, .Count = FRange{1.0, 64.0}},
			{.Kind = EScreenEffect::Invert},
			{.Kind = EScreenEffect::Strobe, .Amount = Share, .Size = Share, .bHasBeats = true},
			{.Kind = EScreenEffect::Echo, .Amount = Share, .Size = Share, .Count = FRange{2.0, 8.0}},
			{.Kind = EScreenEffect::Split, .Amount = Turn, .Size = Share},
		};

		static_assert(UE_ARRAY_COUNT(Fields) == static_cast<int32>(EScreenEffect::Split) + 1, "Every effect says what it reads.");
	}

	const FScreenEffectFields& FScreenEffectFields::Of(const EScreenEffect Kind)
	{
		return Fields[static_cast<int32>(Kind)];
	}
}
