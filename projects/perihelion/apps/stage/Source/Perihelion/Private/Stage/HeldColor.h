#pragma once

#include "Misc/TVariant.h"

#include "PerihelionColorPreset.h"
#include "PerihelionColors.h"
#include "Stage/DeskMoment.h"
#include "Stage/RunningPhaser.h"
#include "Stage/SelectedPlace.h"

namespace Perihelion
{
	/**
	 * What the programmer holds of a channel of colour on one head: nothing, a colour between two of a spread, or a
	 * phaser. The colours follow their presets.
	 */
	class FHeldColor
	{
	public:
		/**
		 * Holds what a command sets at a place of its spread; the phaser is the command's, for its heads to share. Says
		 * whether it sets anything.
		 */
		bool Hold(const FPerihelionColors& Command, const TSharedPtr<FPerihelionColorPhaser>& Phaser, const FSpreadPlace& Place);

		/**
		 * Gives the colours that follow a removed preset the colour it had last, as their own.
		 */
		void Harden(const FPerihelionColorPreset& Removed);

		/**
		 * Whether anything is held.
		 */
		bool IsHeld() const;

		/**
		 * The colour it shows at a moment; none where nothing is held.
		 */
		TOptional<FLinearColor> At(const FDeskMoment& Moment) const;

	private:
		/**
		 * A colour between two of a spread: the spread's own at its places, blended elsewhere.
		 */
		struct FBlend
		{
			/**
			 * The colour it comes from.
			 */
			FPerihelionColor From;

			/**
			 * The colour it goes to.
			 */
			FPerihelionColor To;

			/**
			 * How far it has gone, 0 to 1.
			 */
			double Share = 0.0;
		};

		/**
		 * A phaser of colours on this head.
		 */
		using FRunning = TRunningPhaser<FPerihelionColorPhaser>;

		/**
		 * A colour on the way from one to another, channel by channel.
		 */
		static FLinearColor Blended(const FPerihelionColor& From, const FPerihelionColor& To, double Share, const FDeskMoment& Moment);

		/**
		 * The colour or the phaser; empty where the channel shows what it would without the programmer.
		 */
		TVariant<FEmptyVariantState, FBlend, FRunning> Base;
	};
}
