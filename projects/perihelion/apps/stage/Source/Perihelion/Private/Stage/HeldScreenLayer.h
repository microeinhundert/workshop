#pragma once

#include "Containers/StaticArray.h"

#include "PerihelionScreenLayer.h"
#include "PerihelionScreenOverride.h"
#include "ScreenContent.h"
#include "Stage/DeskMoment.h"
#include "Stage/HeldCount.h"
#include "Stage/HeldNumber.h"
#include "Stage/HeldScreenEffect.h"

namespace Perihelion
{
	/**
	 * One layer the programmer has on the screens, over its generator's own defaults: each number a value, a phaser or
	 * a swing.
	 */
	class FHeldScreenLayer
	{
	public:
		/**
		 * Reads a layer with what a use's overrides of its name change in it.
		 */
		FHeldScreenLayer(const FPerihelionScreenLayer& Layer, TConstArrayView<FPerihelionScreenOverride> Overrides);

		/**
		 * Carries on, at a beat of the show, from where the cycles of the one of its name and generator are in a stack
		 * it takes the place of; where there is none its cycles run on the show's clock.
		 */
		void CarryOnFrom(TConstArrayView<FHeldScreenLayer> Before, double Beat);

		/**
		 * Gives its colours that follow a removed preset the colour it had last, as their own.
		 */
		void Harden(const FPerihelionColorPreset& Removed);

		/**
		 * Whether it changes with the show's beat.
		 */
		bool IsRunning() const;

		/**
		 * The layer at a moment, where the screens' own colours are its palette unless it has one.
		 */
		FScreenLayer At(const FDeskMoment& Moment, const TArray<FLinearColor>& ScreenColors) const;

	private:
		/**
		 * How many channels of numbers it has.
		 */
		static constexpr int32 NumberCount = 16;

		/**
		 * How many channels of whole numbers.
		 */
		static constexpr int32 CountCount = 5;

		/**
		 * Lays parameters over what is held; one left out keeps it.
		 */
		void Hold(const FPerihelionScreenLayerParameters& Asked);

		/**
		 * The layer with what runs through no phaser.
		 */
		FScreenLayer Plain;

		/**
		 * The colours; none for the screens' own.
		 */
		TArray<FPerihelionColor> Palette;

		/**
		 * The channels of numbers, in the order of the table in the source file.
		 */
		TStaticArray<FHeldNumber, NumberCount> Numbers;

		/**
		 * The channels of whole numbers, in the order of theirs.
		 */
		TStaticArray<FHeldCount, CountCount> Counts;

		/**
		 * The effects, in the order they work.
		 */
		TArray<FHeldScreenEffect> Effects;

		/**
		 * How far its cycle runs ahead of the show's clock, cycles, beside its phase.
		 */
		double Ahead = 0.0;
	};
}
