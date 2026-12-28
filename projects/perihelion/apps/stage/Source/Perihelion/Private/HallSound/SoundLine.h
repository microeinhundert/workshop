#pragma once

#include "Containers/Queue.h"
#include "Containers/TripleBuffer.h"
#include "CoreMinimal.h"

#include "HallSound/SoundCue.h"

namespace Perihelion
{
	/**
	 * What the game thread asks of the thread that renders the sound: to play cues from a moment on, or to be silent.
	 */
	struct FSoundOrder
	{
		/**
		 * The number of the run it starts; the run it ends where it plays nothing.
		 */
		uint32 Run = 0;

		/**
		 * Whether it starts a run.
		 */
		bool bPlays = false;

		/**
		 * What the run plays.
		 */
		TArray<FSoundCue> Cues;

		/**
		 * The moment of the opening it starts at, seconds.
		 */
		double Seconds = 0.0;
	};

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
	 * The two ways between the game thread and the thread that renders the sound, neither of which waits for the other:
	 * orders one way, where the sound stands the other.
	 */
	struct FSoundLine
	{
		/**
		 * The orders, which the game thread gives and the rendering thread takes in turn.
		 */
		TQueue<FSoundOrder, EQueueMode::Spsc> Orders;

		/**
		 * The latest reading, which the rendering thread writes and the game thread reads.
		 */
		TTripleBuffer<FSoundReading> Readings{FSoundReading()};
	};
}
