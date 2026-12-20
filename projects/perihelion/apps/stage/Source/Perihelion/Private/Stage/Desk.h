#pragma once

#include "CoreMinimal.h"

#include "PerihelionFixtures.h"
#include "PerihelionLasers.h"
#include "PerihelionNextAct.h"
#include "PerihelionRelease.h"
#include "PerihelionShowParameters.h"
#include "PerihelionStageState.h"
#include "PerihelionTransport.h"
#include "PerihelionViewCommand.h"
#include "Programmer.h"

namespace Perihelion
{
	/**
	 * The stage's lighting desk: the transport playback runs on, the programmer the Director's values go into, and the view. It holds no look: the stage asks the show model for the look at the
	 * desk's moment beneath the desk's programmer. Everything it holds follows from the commands and the time advanced alone, never from the wall clock, so the same commands always give the same
	 * show. Every command takes its values as they come over the wire and clamps them into their ranges.
	 */
	class FDesk
	{
	public:
		/** The score's tempo, beats per minute, at rate 1. */
		static constexpr double BeatsPerMinute = 128.0;

		/** The timeline's length, seconds: six acts, after which it loops. */
		static constexpr double LoopSeconds = 90.0;

		/** How long one act lasts, seconds. */
		static constexpr double ActSeconds = 15.0;

		/** The longest step one advance takes on the timeline, seconds, so a hitch of the game thread does not jump the show. */
		static constexpr double LongestStepSeconds = 0.5;

		/** Moves the transport to a moment and sets whether and how fast it plays. */
		void SetTransport(const FPerihelionTransport& Transport);

		/** Clears what the programmer holds on channels, so playback takes them over again. */
		void Release(const FPerihelionRelease& Release);

		/** Programs the show's global parameters the command carries. */
		void SetShow(const FPerihelionShowParameters& Show);

		/** Programs the fixtures the command names, entry by entry. */
		void SetFixtures(const FPerihelionFixtures& Fixtures);

		/** Programs the laser banks the command names, entry by entry. */
		void SetLasers(const FPerihelionLasers& Lasers);

		/** Changes the view. */
		void SetView(const FPerihelionViewCommand& View);

		/** Jumps to 1.25 s into the next act. */
		void NextAct(const FPerihelionNextAct& NextAct);

		/** Advances by a span of real time, seconds: the transport moves on by it times the rate, at most `LongestStepSeconds`. */
		void Advance(double RealSeconds);

		/** The transport's moment, seconds, from 0 up to `LoopSeconds`. */
		double Seconds() const;

		/** The act the stage plays: the programmer's, or the act of the moment. */
		int32 Act() const;

		/** The view, with the watcher's turn, tilt and zoom. */
		const FPerihelionViewCommand& View() const;

		/** What the programmer holds, for the show model. */
		const FProgrammer& Programmer() const;

		/** What the stage reports of itself. */
		FPerihelionStageState State() const;

	private:
		/** The transport. */
		FPerihelionTransport Transport;

		/** The view. */
		FPerihelionViewCommand ViewCommand;

		/** What the programmer holds. */
		FProgrammer Programmed;
	};
}
