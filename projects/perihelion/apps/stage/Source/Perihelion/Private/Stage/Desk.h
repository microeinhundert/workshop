#pragma once

#include "PerihelionFixtures.h"
#include "PerihelionLasers.h"
#include "PerihelionNextAct.h"
#include "PerihelionRelease.h"
#include "PerihelionShowParameters.h"
#include "PerihelionStageState.h"
#include "PerihelionTransport.h"
#include "PerihelionTrusses.h"
#include "PerihelionViewCommand.h"
#include "Score.h"
#include "ShowFrame.h"
#include "Stage/Programmer.h"

namespace Perihelion
{
	/**
	 * The stage's lighting desk: playback (the built-in score at the transport's moment), the programmer the Director's values go into, and the View. Everything it shows follows from the commands
	 * and the time advanced alone, never from the wall clock, so the same commands always give the same show.
	 */
	class FDesk
	{
	public:
		/** How long one act lasts, seconds. */
		static constexpr double ActSeconds = Score::LoopSeconds / ActCount;

		/** The longest step one advance takes on the timeline, seconds, so a hitch of the game thread does not jump the show. */
		static constexpr double LongestStepSeconds = 0.5;

		/** Moves the transport to a moment and sets whether and how fast it plays. */
		void SetTransport(const FPerihelionTransport& Transport);

		/** Clears what the programmer holds on channels, so playback takes them over again. */
		void Release(const FPerihelionRelease& Release);

		/** Programs the fields of the show's state the command sets. */
		void SetShow(const FPerihelionShowParameters& Show);

		/** Programs the heads the command names, entry by entry. */
		void SetFixtures(const FPerihelionFixtures& Fixtures);

		/** Programs the rails and flown battens the command names, entry by entry. */
		void SetTrusses(const FPerihelionTrusses& Trusses);

		/** Programs the laser projectors the command names, entry by entry. */
		void SetLasers(const FPerihelionLasers& Lasers);

		/** Changes the View. */
		void SetView(const FPerihelionViewCommand& View);

		/** Jumps to 1.25 s into the next act. */
		void NextAct(const FPerihelionNextAct& NextAct);

		/** Advances by a span of the world's time, seconds: the transport moves on by it times the rate, at most `LongestStepSeconds`. */
		void Advance(double WorldSeconds);

		/** The transport's moment, seconds, from 0 up to the score's 90. */
		double Seconds() const;

		/** The act the stage plays: the programmed clock's, or the act of the transport's moment. */
		int32 Act() const;

		/** The View, with the watcher's turn, tilt and zoom. */
		const FPerihelionViewCommand& View() const;

		/** What the stage shows now: the score's frame at the transport's moment, for the View's set, with the programmer over it. */
		FShowFrame Frame() const;

		/** What the stage reports of itself. */
		FPerihelionStageState State() const;

	private:
		/** The show state the stage plays now: the score's at the transport's moment, its tempo times the rate, with the programmer's fields over it. */
		FShowState ShowState() const;

		/** The transport. */
		FPerihelionTransport Transport;

		/** The View. */
		FPerihelionViewCommand ViewCommand;

		/** The programmer. */
		FProgrammer Programmer;
	};
}
