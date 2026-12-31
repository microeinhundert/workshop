#pragma once

#include "CoreMinimal.h"

#include "Score/OpeningSource.h"
#include "Score/ScoreSource.h"
#include "Stage/ShowMoment.h"

namespace Perihelion
{
	/**
	 * What the desk plays: a score, and the opening that leads into it. It alone knows which
	 * of them a moment belongs to, and answers with a state whose source plays the rest. A
	 * copy shares the sources, which never change, so it may be handed to another thread.
	 */
	class FPlayback
	{
	public:
		/**
		 * Plays a score, with an opening that shows no name.
		 */
		explicit FPlayback(TSharedRef<const IScoreSource> InScore);

		/**
		 * Plays another score from now on, which the opening leads into with the name it shows.
		 */
		void Play(TSharedRef<const IScoreSource> Score);

		/**
		 * Where a moment of another score lies in this one: at the same, or on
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
		 * A time taken into the score's length, seconds.
		 */
		double Wrapped(double Seconds) const;

		/**
		 * How long the score plays before it begins again, seconds.
		 */
		double LengthSeconds() const;

		/**
		 * When the act after the one at a moment starts, seconds: the
		 * score's first after its last, and after any moment of the opening.
		 */
		double NextActAfter(const FShowMoment& Moment) const;

	private:
		/**
		 * The score.
		 */
		TSharedRef<const IScoreSource> ScoreSource;

		/**
		 * The opening that leads into it.
		 */
		TSharedRef<const FOpeningSource> OpeningSource;
	};
}
