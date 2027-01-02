#pragma once

#include "CoreMinimal.h"

#include "Score/EndSource.h"
#include "Score/OpeningSource.h"
#include "Score/ScoreSource.h"
#include "Stage/ShowMoment.h"
#include "Stage/ShowPart.h"

namespace Perihelion
{
	/**
	 * What the desk plays: a score, for as long as the show lasts, the opening that leads into it and the dark it ends
	 * in. It alone knows which of them a moment belongs to, and answers with a state whose source plays the rest.
	 * A copy shares the sources, which never change, so it may be handed to another thread.
	 *
	 * A show lasts as long as its score, or as long as a track it is played to. Its moments are counted from
	 * its own start to its own end, and a score that is shorter goes round within it, on its own clock. A
	 * show with a track ends with it, once and for all, and one without begins again.
	 *
	 * Of a show to several tracks it plays one part at a time, and the desk goes over to the next.
	 */
	class FPlayback
	{
	public:
		/**
		 * Plays a score, with an opening that shows no name, for as long as
		 * the score lasts, over and over, or once for some seconds, up to the end of the desk's step.
		 */
		explicit FPlayback(TSharedRef<const IScoreSource> InScore, TOptional<double> ForSeconds = {});

		/**
		 * Plays a part of a show, with an opening that shows no name.
		 */
		explicit FPlayback(const FShowPart& Part);

		/**
		 * Plays another part from now on, which the opening leads into with the name it shows.
		 */
		void Play(const FShowPart& Part);

		/**
		 * Whether this score is the one that is played.
		 */
		bool IsOf(const IScoreSource& Score) const;

		/**
		 * Whether Clips play the score (`IPlaybackSource::HasClips`).
		 */
		bool HasClips() const;

		/**
		 * Where a moment of another show that is not over lies in this one: at the same, or at its end where it
		 * is over by then, and the opening with it. That is the last step of a show that would begin again.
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
		 * Nothing comes before the opening's start, and out of it the show plays on. Past its
		 * end a show with a track is over, and has nothing before its start; one without goes round.
		 */
		FShowMoment MomentAt(const FShowMoment& Run, double Position) const;

		/**
		 * Another moment of a run, by the show's own seconds from its start.
		 */
		FShowMoment MomentInShow(const FShowMoment& Run, double Seconds) const;

		/**
		 * The first moment of the part, seconds: 0, or where it is entered from the one before.
		 */
		double FirstSeconds() const;

		/**
		 * Whether the part follows another, with nothing of its own before its first moment.
		 */
		bool FollowsOn() const;

		/**
		 * How long ago the sound of the part had ended at a place on a run's clock, seconds; below 0 before that.
		 */
		double SinceSoundEnded(const FShowMoment& Run, double Position) const;

		/**
		 * The dark some seconds after the sound of a part that ends. One without an end has none.
		 */
		FShowMoment AfterEnd(double Seconds) const;

		/**
		 * The moment of its last step, seconds.
		 */
		double LastStep() const;

		/**
		 * Whether an act of the show begins after a moment of it,
		 * and the part lasts for some seconds more of it at least.
		 */
		bool HasActAfter(const FShowMoment& Moment, double EntrySeconds) const;

		/**
		 * A time taken into the show's length, seconds, as if it went round.
		 */
		double Wrapped(double Seconds) const;

		/**
		 * A time of the show on its score's own clock, seconds, from 0 up to the score's length.
		 */
		double InScore(double Seconds) const;

		/**
		 * How long the show lasts before it is over or begins again, seconds.
		 */
		double LengthSeconds() const;

		/**
		 * The moment some seconds into the act after the one at a moment, seconds: the show's first
		 * after its last, after any moment of the opening, and where the show ends before that moment.
		 */
		double IntoActAfter(const FShowMoment& Moment, double EntrySeconds) const;

	private:
		/**
		 * A moment of the show by its own seconds, from before its start to past its end, with no opening before it.
		 */
		FShowMoment InShow(double Seconds) const;

		/**
		 * When the next act after a moment of the show begins, seconds, past the part's end too.
		 */
		double NextActStart(double Seconds) const;

		/**
		 * The score.
		 */
		TSharedRef<const IScoreSource> ScoreSource;

		/**
		 * How long the show lasts, seconds: a whole number of the desk's steps.
		 */
		double Length;

		/**
		 * The moment the sound of its track ends, seconds; that length without one.
		 */
		double SoundEndsAt;

		/**
		 * The moment the part is entered at from the one before, seconds; none for the first.
		 */
		TOptional<double> EntersAt;

		/**
		 * What follows its end; null where it begins again.
		 */
		TSharedPtr<const FEndSource> EndSource;

		/**
		 * The opening that leads into it.
		 */
		TSharedRef<const FOpeningSource> OpeningSource;
	};
}
