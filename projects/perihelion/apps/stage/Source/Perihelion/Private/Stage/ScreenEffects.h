#pragma once

#include "ScreenContent.h"
#include "Stage/CommandRanges.h"

namespace Perihelion
{
	/**
	 * Which fields of an effect its kind reads beside its `Wet`, and over which range: the ranges
	 * `CommandRanges` declares for the fields are as wide as the widest of these.
	 */
	struct FScreenEffectFields
	{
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
	};

	/**
	 * What an effect of a kind adds to what its layer costs to draw. The numbers
	 * are what the shaders do for it (`StageScreenLayer.ush`), as its Spec holds.
	 */
	struct FScreenEffectCost
	{
		/**
		 * The parts it draws the layer in: 3 where it has each of a screen's colours at a place of its own.
		 */
		int32 Parts = 1;

		/**
		 * The places the desk asks for the layer's colour at: 3 where it cuts the light into steps,
		 * the texel's own and two beside it, by which it knows how wide the edge between two steps is.
		 */
		int32 Places = 1;

		/**
		 * Whether it draws the layer as often as it counts to.
		 */
		bool bRepeats = false;

		/**
		 * Whether a texel shows a whole block of its size, which hides how the other effects bend a drawing. The
		 * larger the block, the more a texel shows; of every other kind the smaller size costs as much or more.
		 */
		bool bShowsBlocks = false;

		/**
		 * How many times as wide an effect of the kind makes a texel of a drawing; none where it bends nothing.
		 */
		double (*Stretch)(const FScreenEffect& Effect) = nullptr;
	};

	/**
	 * All that is particular to a kind of effect, a row of one table.
	 */
	struct FScreenEffectKind
	{
		/**
		 * An effect of the kind where a command leaves every field
		 * out. A field it does not read is `FScreenEffect`'s own.
		 */
		FScreenEffect Plain;

		/**
		 * What it reads.
		 */
		FScreenEffectFields Fields;

		/**
		 * What it costs.
		 */
		FScreenEffectCost Cost;

		/**
		 * Whether a mask takes it: it moves the drawing or repeats it.
		 * The others work on colours or light, and a mask has neither.
		 */
		bool bFitsMask = false;

		/**
		 * The kind's row.
		 */
		static const FScreenEffectKind& Of(EScreenEffect Kind);
	};
}
