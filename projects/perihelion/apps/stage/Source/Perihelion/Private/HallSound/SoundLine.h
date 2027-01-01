#pragma once

#include "Containers/TripleBuffer.h"
#include "CoreMinimal.h"
#include "Misc/TVariant.h"

#include "HallSound/SoundCue.h"

namespace Perihelion
{
	/**
	 * The order to be silent.
	 */
	struct FSoundSilence
	{
	};

	/**
	 * The order to play a sheet of cues from a moment on. A run of a number that plays already goes on where it stands,
	 * with the sheet the order has: more was laid over what it plays.
	 */
	struct FSoundRun
	{
		/**
		 * The number of the run, which its readings carry.
		 */
		uint32 Run = 0;

		/**
		 * What it plays.
		 */
		TSharedRef<const FSoundCueSheet> Sheet;

		/**
		 * The moment of the opening it starts at, seconds.
		 */
		double Seconds = 0.0;
	};

	/**
	 * What the game thread asks of the thread that renders the
	 * sound: to be silent, or to play a run. Only the latest counts.
	 */
	using FSoundOrder = TVariant<FSoundSilence, FSoundRun>;

	/**
	 * Where the rendered sound stands: a moment of the opening against the audio device's own clock.
	 */
	struct FSoundReading
	{
		/**
		 * The number of the run that is rendered; 0 before the first.
		 */
		uint32 Run = 0;

		/**
		 * The device's clock as the last block began, seconds.
		 */
		double Clock = 0.0;

		/**
		 * The moment of the opening that block begins with, seconds.
		 */
		double Moment = 0.0;
	};

	/**
	 * The two ways between the game thread and the thread that renders the sound, neither of which
	 * waits for the other or takes or gives back memory on the rendering thread: the latest order
	 * one way, where the sound stands the other. A sheet of cues stays in the line for as long as
	 * the rendering thread reads it, so it is the game thread that lets the last of it go.
	 */
	struct FSoundLine
	{
		/**
		 * How many orders `Orders` keeps: each of its places holds the sheet of the
		 * order that was last written there until another is (`LetGoOfOldOrders`).
		 */
		static constexpr int32 OrderPlaces = 3;

		/**
		 * The latest order, which the game thread writes and the rendering thread reads.
		 */
		TTripleBuffer<FSoundOrder> Orders;

		/**
		 * The latest reading, which the rendering thread writes and the game thread reads.
		 */
		TTripleBuffer<FSoundReading> Readings{FSoundReading()};
	};
}
