#pragma once

#include "ScreenContent.h"
#include "Stage/CommandRanges.h"

namespace Perihelion
{
	/**
	 * Which fields of an effect its kind reads, and over which range: the ranges `CommandRanges` declares for the
	 * fields are as wide as the widest of these.
	 */
	struct FScreenEffectFields
	{
		/**
		 * The kind.
		 */
		EScreenEffect Kind = EScreenEffect::Pixelate;

		/**
		 * The range of its strength; none where it has none.
		 */
		TOptional<CommandRanges::FRange> Amount;

		/**
		 * The range of its direction; none where it has none.
		 */
		TOptional<CommandRanges::FRange> Angle;

		/**
		 * The range of its size; none where it has none.
		 */
		TOptional<CommandRanges::FRange> Size;

		/**
		 * The range of its count; none where it counts nothing.
		 */
		TOptional<CommandRanges::FRange> Count;

		/**
		 * Whether it has variations to pick by a seed.
		 */
		bool bHasSeed = false;

		/**
		 * Whether it has a cycle of its own.
		 */
		bool bHasBeats = false;

		/**
		 * What a kind reads.
		 */
		static const FScreenEffectFields& Of(EScreenEffect Kind);
	};
}
