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
	 *
	 * While it holds the head's light, the rotating gobo wheel waits. The show turns that wheel under its own dark
	 * cues, and under a held light the turn would show: the slots between pass through the beam. It waits at the slot
	 * the show had in as the light was first held, until the head is released or the wheel is held itself. The colour
	 * wheel and the static gobos would show their slots too, but the show never turns them, and its prism swings in on
	 * an arm, which takes no light away.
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
		 * Has the rotating gobo wheel wait at the slot the show has in it, where the light is held and the wheel does
		 * not wait already.
		 */
		void KeepGobo(int32 Shown);

		/**
		 * The slot the rotating gobo wheel waits at, if it does.
		 */
		TOptional<int32> WaitingGobo() const;

		/**
		 * Gives the colours that follow a removed preset the colour it had last, as their own.
		 */
		void Harden(FHardenedPhasers& Phasers);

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
		 * The slot the show had in the rotating gobo wheel as the light was first held; none while it is not.
		 */
		TOptional<int32> KeptGobo;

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
