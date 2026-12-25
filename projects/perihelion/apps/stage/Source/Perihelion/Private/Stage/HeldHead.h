#pragma once

#include "Containers/StaticArray.h"

#include "PerihelionFixtureParameters.h"
#include "PerihelionSelection.h"
#include "ShowFrame.h"
#include "Stage/HeldColor.h"
#include "Stage/HeldCount.h"
#include "Stage/HeldNumber.h"
#include "Stage/SelectedPlace.h"

namespace Perihelion
{
	/**
	 * What the programmer holds of one moving head: each channel its own value, spread, phaser or swing.
	 */
	class FHeldHead
	{
	public:
		/**
		 * Holds the channels an entry sets on what its selection picked, each at its place; a channel left out keeps
		 * what was held.
		 */
		static void Hold(TArrayView<FHeldHead> Held, const FPerihelionFixtureParameters& Command, const FPerihelionSelection& Selection, TConstArrayView<FSelectedPlace> Picked);

		/**
		 * Gives the colours that follow a removed preset the colour it had last, as their own.
		 */
		void Harden(const FPerihelionColorPreset& Removed);

		/**
		 * Whether any channel is held.
		 */
		bool IsHeld() const;

		/**
		 * Whether its light moves with the show's beat: its dimmer, its shutter or its strobe rate does.
		 */
		bool DoesLightRun() const;

		/**
		 * Has the light in a state run on to a beat, over the state without the programmer.
		 */
		void RunLight(const FFixtureState& Under, double Beat, FFixtureState& State) const;

		/**
		 * Writes the held channels at a moment over a state, a held colour as its flags beneath the held flags.
		 */
		void LayOver(const FDeskMoment& Moment, FFixtureState& State) const;

	private:
		/**
		 * How many channels of numbers it has.
		 */
		static constexpr int32 NumberCount = 33;

		/**
		 * The channels of numbers, in the order of the table in the source file.
		 */
		TStaticArray<FHeldNumber, NumberCount> Numbers;

		/**
		 * The rotating gobo wheel's slot.
		 */
		FHeldCount RotatingGobo;

		/**
		 * The colour.
		 */
		FHeldColor Color;

		/**
		 * How the shutter runs.
		 */
		TOptional<EPerihelionShutterMode> ShutterMode;

		/**
		 * The prism in the beam.
		 */
		TOptional<EPerihelionPrism> Prism;
	};
}
