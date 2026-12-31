#pragma once

#include "CoreMinimal.h"

#include "Score/OpeningSource.h"
#include "Score/ScoreSource.h"
#include "Stage/ShowMoment.h"

namespace Perihelion
{
	/**
	 * What the desk plays: a score, for as long as the show lasts, and the opening that leads into it. It
	 * alone knows which of them a moment belongs to, and answers with a state whose source plays the rest.
	 * A copy shares the sources, which never change, so it may be handed to another thread.
	 *
	 * A show lasts as long as its score, or as long as a track it is played to. Its moments are counted from
	 * its own start to its own end, and a score that is shorter goes round within it, on its own clock.
	 */
	class FPlayback
	{
	public:
		/**
		 * Plays a score, with an opening that shows no name, for as long as
		 * the score lasts or for some seconds, up to the end of the desk's step.
		 */
		explicit FPlayback(TSharedRef<const IScoreSource> InScore, TOptional<double> ForSeconds = {});

		/**
		 * Plays another score from now on, for as long as it lasts or for
		 * some seconds, which the opening leads into with the name it shows.
		 */
		void Play(TSharedRef<const IScoreSource> Score, TOptional<double> ForSeconds = {});

		/**
		 * Whether this score is the one that is played.
		 */
		bool IsOf(const IScoreSource& Score) const;

		/**
		 * Where a moment of another show lies in this one: at the same, or on
		 * its last step where it has ended by then, and the opening with it.
		 */
		FShowMoment Within(const FShowMoment& Moment) const;

		/**
		 * Has the opening show a name on the LED wall, or none.
		 */
		void NameOpening(TSharedPtr<const FWallName> Name);

		/**
		 * The name the opening shows; null where it has none.
		 */
		const TSharedPtr<const FWallName>& OpeningName() const;

		/**
		 * The state it plays at a moment.
		 */
		FShowState StateAt(const FShowMoment& Moment) const;

		/**
		 * Another moment of a run, by its place on the clock that run is counted by (`FShowMoment::Position`), seconds.
		 * Nothing comes before the opening's start, and out of it the show plays on; without one, the show goes round.
		 */
		FShowMoment MomentAt(const FShowMoment& Run, double Position) const;

		/**
		 * Another moment of a run, by the show's own seconds from its start.
		 */
		FShowMoment MomentInShow(const FShowMoment& Run, double Seconds) const;

		/**
		 * A time taken into the show's length, seconds.
		 */
		double Wrapped(double Seconds) const;

		/**
		 * A time of the show on its score's own clock, seconds, from 0 up to the score's length.
		 */
		double InScore(double Seconds) const;

		/**
		 * How long the show lasts before it begins again, seconds.
		 */
		double LengthSeconds() const;

		/**
		 * When the act after the one at a moment starts, seconds: the show's
		 * first after its last, and after any moment of the opening.
		 */
		double NextActAfter(const FShowMoment& Moment) const;

	private:
		/**
		 * The score.
		 */
		TSharedRef<const IScoreSource> ScoreSource;

		/**
		 * How long the show lasts, seconds: a whole number of the desk's steps.
		 */
		double Length;

		/**
		 * The opening that leads into it.
		 */
		TSharedRef<const FOpeningSource> OpeningSource;
	};
}
