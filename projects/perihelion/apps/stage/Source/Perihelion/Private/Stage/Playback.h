#pragma once

#include "CoreMinimal.h"

#include "Score/EndSource.h"
#include "Score/OpeningSource.h"
#include "Score/ScoreSource.h"
#include "Stage/CraneFlight.h"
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
		 * The second of the whole show a moment is, counted from its first beat and under 0 in the opening. It runs on
		 * over the dark and from one part into the next, but for what the stage waited for a part that was late.
		 */
		double ShowSeconds(const FShowMoment& Moment) const;

		/**
		 * The second of the whole show a part that follows starts at, after a pause, seconds
		 * (`FShowPart::StartsAt`): where that count has it by the parts alone, whatever went on from before.
		 */
		double NextStartsAt(const FShowPart& Next, double PauseSeconds) const;

		/**
		 * Has the crane and the count of the whole show's seconds go on from another playback, at a second
		 * of that count and a moment the desk stands at now, until the show starts anew. Where this part,
		 * or a round of it, has only begun, a crane that is home flies as it does after a jump.
		 */
		void GoOnFrom(const FPlayback& Before, double AtShowSeconds, const FShowMoment& Stands, bool bHasOnlyBegun);

		/**
		 * How far the count is ahead of where the parts alone have it, for what went on from before, seconds.
		 */
		double AheadSeconds() const;

		/**
		 * Has both go by this part alone from a moment on: what a jump to it does.
		 */
		void StartAnew();

		/**
		 * Follows the desk from one moment to another: what went on from before ends with the dark after
		 * a part, and where a score begins its next round it goes on into that, if the crane is not home yet.
		 */
		void Follow(const FShowMoment& From, const FShowMoment& To);

		/**
		 * Where the crane's operators have its camera at a moment.
		 */
		FCranePose CraneAt(const FShowMoment& Moment) const;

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
		 * A moment on the part's own clock, seconds: under 0 in the opening, and past its end in the dark.
		 */
		double SinceFirstBeat(const FShowMoment& Moment) const;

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
		 * How the crane is flown over it, and the second of the whole show its own moment 0 falls on.
		 */
		struct FCourse
		{
			/**
			 * The crane's flight.
			 */
			TSharedRef<const FCraneFlight> Crane;

			/**
			 * The second of the whole show (`FShowPart::StartsAt`).
			 */
			double StartSeconds = 0.0;

			/**
			 * How far the flight's own seconds are ahead of the part's: in the dark an
			 * ended part's flight goes on over another part, which counts from elsewhere.
			 */
			double CraneAheadSeconds = 0.0;
		};

		/**
		 * The course this part has of its own.
		 */
		FCourse Own;

		/**
		 * The one that goes on from what played before it, in its place; none after a jump.
		 */
		TOptional<FCourse> GoingOn;

		/**
		 * The course that holds.
		 */
		const FCourse& Course() const;

		/**
		 * The moment of the flight that a second of the whole show falls on.
		 */
		double InFlight(double AtShowSeconds) const;

		/**
		 * The moment the crane is to be home by: the end of the light or of the sound, whichever is first.
		 */
		double FliesUntil() const;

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
