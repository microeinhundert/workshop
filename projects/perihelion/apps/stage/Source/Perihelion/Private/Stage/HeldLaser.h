#pragma once

#include "Containers/StaticArray.h"

#include "PerihelionLaserParameters.h"
#include "PerihelionSelection.h"
#include "ShowFrame.h"
#include "Stage/HeldColor.h"
#include "Stage/HeldCount.h"
#include "Stage/HeldNumber.h"
#include "Stage/SelectedPlace.h"

namespace Perihelion
{
	/**
	 * What the programmer holds of one laser projector: each channel its own value, spread, phaser or swing.
	 */
	class FHeldLaser
	{
	public:
		/**
		 * Holds the channels an entry sets on what its selection picked,
		 * each at its place; a channel left out keeps what was held.
		 */
		static void Hold(TArrayView<FHeldLaser> Held, const FPerihelionLaserParameters& Command, const FPerihelionSelection& Selection, TConstArrayView<FSelectedPlace> Picked);

		/**
		 * Gives the colours that follow a removed preset the colour it had last, as their own.
		 */
		void Harden(FHardenedPhasers& Phasers);

		/**
		 * Whether any channel is held.
		 */
		bool IsHeld() const;

		/**
		 * Whether its level is held, whatever that is.
		 */
		bool HoldsLevel() const;

		/**
		 * Whether it gives light of its own: its level is held, and at more than a still 0.
		 */
		bool IsLighting() const;

		/**
		 * Writes the held channels at a moment over a state.
		 */
		void LayOver(const FDeskMoment& Moment, FLaserState& State) const;

	private:
		/**
		 * How many channels of numbers it has.
		 */
		static constexpr int32 NumberCount = 8;

		/**
		 * The channels of numbers, in the order of the table in the source file.
		 */
		TStaticArray<FHeldNumber, NumberCount> Numbers;

		/**
		 * How many beams the figure is drawn as.
		 */
		FHeldCount Beams;

		/**
		 * The colour.
		 */
		FHeldColor Color;

		/**
		 * The figure.
		 */
		TOptional<EPerihelionLaserPattern> Pattern;
	};
}
