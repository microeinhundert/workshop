#pragma once

#include "CoreMinimal.h"

#include "HallSound/ShowMeasurer.h"
#include "HallSound/SoundWorker.h"
#include "HallSound/TrackLoader.h"
#include "PerihelionShowLoad.h"
#include "PerihelionShowStart.h"
#include "PerihelionShowState.h"
#include "PerihelionTrackLoad.h"
#include "PerihelionTransport.h"

namespace Perihelion
{
	struct FShowMoment;

	/**
	 * A jump to another track of the show's list.
	 */
	struct FTrackJump
	{
		/**
		 * The track's place in the list.
		 */
		int32 Place = 0;

		/**
		 * The moment in it, and whether and how fast it plays from there.
		 */
		FPerihelionTransport Transport;

		/**
		 * Whether it plays only once the flash warning is answered.
		 */
		bool bWaitsForWarning = false;

		/**
		 * Whether its track is gone with the list before, and the show stays where it is: it only plays or holds then.
		 */
		bool bStays = false;

		/**
		 * How the show starts over, where it is no jump into it but a new start.
		 */
		TOptional<FPerihelionShowStart> Start;

		/**
		 * How often the show goes on to the next act once it has started over.
		 */
		int32 NextActs = 0;
	};

	/**
	 * A track that plays from now on.
	 */
	struct FTrackLanding
	{
		/**
		 * The track.
		 */
		FTrack Track;

		/**
		 * Whether it plays as one that follows another.
		 */
		bool bDoesFollow = false;

		/**
		 * Whether it is the first of a list that came in for another.
		 */
		bool bIsOfNewList = false;

		/**
		 * The jump it was made ready for; none where it comes in at the moment the show stands at.
		 */
		TOptional<FTrackJump> Jump;

		/**
		 * The second of the whole show its own moment 0 falls on (`FShowPart::StartsAt`).
		 */
		double StartsAt = 0.0;
	};

	/**
	 * What comes after the track that plays.
	 */
	struct FNextTrack
	{
		/**
		 * How long the pause before it is, seconds.
		 */
		double PauseSeconds = 0.0;

		/**
		 * The track; none as long as it is not ready.
		 */
		TOptional<FTrack> Track;

		/**
		 * Whether two are the same.
		 */
		bool operator==(const FNextTrack& Other) const = default;
	};

	/**
	 * Keeps the tracks a show is played to, one after the other, and has the one that plays and the next ready, and no
	 * third. What plays goes on whatever is asked for, until what was asked for is there, and a track that cannot be
	 * had is left out with its reason. A show to one track, as `LoadTrack` asks for, is a list of one.
	 *
	 * A list is measured whole before it is taken (`FShowMeasurer`). Where the track that plays is in it, that plays
	 * on at its new place, and only what comes after it changes. Otherwise the list waits for its first track,
	 * while the old one plays; if none of it can be had, the old list stays.
	 *
	 * It decides nothing of time: the desk goes over from track to track, and tells.
	 */
	class FShowLoader
	{
	public:
		/**
		 * A loader that asks at a port of the loopback address;
		 * without one there is nobody to ask, and every list is refused.
		 */
		explicit FShowLoader(TOptional<int32> Port, FSoundWorker Worker = SoundWorkers::OnTasks());

		/**
		 * Has the show be played to a list of tracks, once every one of them is measured, for an output of a rate,
		 * frames a second, or for their lengths alone where there is none.
		 */
		void Load(const FPerihelionShowLoad& Command, TOptional<int32> InSampleRate);

		/**
		 * Has it be played to one track alone, which is not measured
		 * before: its own loading says what is wrong with it.
		 */
		void Load(const FPerihelionTrackLoad& Command, TOptional<int32> InSampleRate);

		/**
		 * Lets go of every track, and of what is on its way. Whether the show was played to one.
		 */
		bool Unload();

		/**
		 * Takes a command of the transport that goes to another track, which then plays once it is ready. Whether it
		 * took it: the desk carries out every other one, and until then a jump before plays and holds as that one says.
		 * One that waits for the answer to the flash warning does so there too.
		 */
		bool Jump(const FPerihelionTransport& Command, bool bWaitsForWarning = false);

		/**
		 * Has a jump that is to play wait for the answer to the flash warning, which has come up since it was sent.
		 */
		void WaitForWarning();

		/**
		 * Has a new start that waits for its track be followed by the next act. Whether one waits.
		 */
		bool NextActAfterStart();

		/**
		 * Lets go of the jump that waits, for a command that goes elsewhere but plays or holds as that one said.
		 */
		TOptional<FTrackJump> DropJump();

		/**
		 * Whether a jump, or a new start, waits for its track.
		 */
		bool IsJumping() const;

		/**
		 * Takes a new start of the show where that goes to another track than the one that plays. Whether it did.
		 */
		bool StartOver(const FPerihelionShowStart& Start, const FPerihelionTransport& Transport);

		/**
		 * Has the next track be the one that plays: the desk has gone over into it. It was ready, as `Next` said.
		 */
		void Turn();

		/**
		 * The track that plays from now on where that changed by a command, once for each; none
		 * otherwise. It also has the next one made ready, which is the first again once the show
		 * is over, so the stage asks every frame, and says whether the show is over or in a pause.
		 */
		TOptional<FTrackLanding> Take(bool bIsOver, bool bIsPause = false);

		/**
		 * Has the track a command asked for come before anything else goes on, for a run that starts with one.
		 */
		TOptional<FTrackLanding> Wait();

		/**
		 * What comes after the track that plays; none where the show ends with it.
		 */
		TOptional<FNextTrack> Next() const;

		/**
		 * The place a jump to the next track of the list goes to, or to
		 * the first after the last; none where the list has no other.
		 */
		TOptional<int32> PlaceAfter() const;

		/**
		 * When the sound of a track of the list starts in its own score, seconds.
		 */
		double StartsAt(int32 InPlace) const;

		/**
		 * How many tracks the list has.
		 */
		int32 Num() const;

		/**
		 * A moment the desk stands at as one of the whole show, seconds. It is played to a track.
		 */
		double ShowSeconds(const FShowMoment& Moment) const;

		/**
		 * How long the whole show is, seconds, with its pauses; 0 where it is played to no track.
		 */
		double ShowLengthSeconds() const;

		/**
		 * What the stage says of its list.
		 */
		FPerihelionShowState State() const;

		/**
		 * What it says of the track that plays.
		 */
		const FPerihelionTrackState& TrackState() const;

		/**
		 * The Score that plays over its track; null while the built-in one does.
		 */
		TSharedPtr<const FLoadedScore> Score() const;

		/**
		 * Whether a Score is on its way that a command asked for, or a list with one that is still looked at.
		 */
		bool IsScoreComing() const;

	private:
		/**
		 * A track of a list.
		 */
		struct FEntry
		{
			/**
			 * What was asked for.
			 */
			FPerihelionShowTrack Asked;

			/**
			 * How long it is.
			 */
			FTrackMeasure Measure;

			/**
			 * When it starts in the show, seconds.
			 */
			double StartSeconds = 0.0;

			/**
			 * How long it plays there, seconds.
			 */
			double LengthSeconds = 0.0;

			/**
			 * Why it could not be made ready; empty as long as nothing is wrong with it.
			 */
			FString Failure;
		};

		/**
		 * A list that is being measured.
		 */
		struct FCheck
		{
			/**
			 * The list.
			 */
			TArray<FPerihelionShowTrack> Tracks;

			/**
			 * What measures it.
			 */
			TUniquePtr<FShowMeasurer> Measurer;

			/**
			 * Whether the show was started over since it was asked for, so that it begins with its first track.
			 */
			bool bStartsOver = false;
		};

		/**
		 * A list that waits for a track of it to come in.
		 */
		struct FReplacement
		{
			/**
			 * The list.
			 */
			TArray<FEntry> Entries;

			/**
			 * The place of the track it waits for.
			 */
			int32 Place = 0;

			/**
			 * Whether it waits for its first track because the show
			 * starts over, and not for want of the one that plays.
			 */
			bool bStartsOver = false;

			/**
			 * Whether a command after that start went elsewhere, so the one that plays may play on in it after all.
			 */
			bool bIsLeft = false;
		};

		/**
		 * Where in its own score the track that plays is entered, seconds: one
		 * that is not the first begins where its sound starts, which may be later.
		 */
		double PresentEntersAt() const;

		/**
		 * The second of the whole show that track has its own moment 0 at (`FTrackLanding::StartsAt`). A
		 * track that failed has its place in the list and not in the show, which passes over it.
		 */
		double PresentStartsAt() const;

		/**
		 * The command that loads a track of a list.
		 */
		static FPerihelionTrackLoad LoadOf(const FPerihelionShowTrack& Track);

		/**
		 * Lays the tracks of a list out in the show, one behind the other.
		 */
		static void Arrange(TArray<FEntry>& List);

		/**
		 * How long a list is, seconds, with its pauses.
		 */
		static double LengthOf(const TArray<FEntry>& List);

		/**
		 * Takes the list that was measured, or says why it is not taken.
		 */
		void TakeCheck();

		/**
		 * Has a list be the show's: at once where the track that plays is in it, unless the show is to begin with
		 * another, and once its first track is there otherwise.
		 */
		void Adopt(TArray<FEntry>&& List, bool bStartsOver);

		/**
		 * Has a list that is on its way come in as into a show that plays, and no longer as into one that starts.
		 */
		void LeaveStart();

		/**
		 * The place of a track in a list, the nearest to another place
		 * where it is there more than once; none where it is not.
		 */
		static int32 NearestOf(TConstArrayView<FEntry> List, const FString& Track, int32 InPlace);

		/**
		 * Has a jump that waits go to the same track in a list that is about to be the show's. Whether the list has it.
		 */
		bool TakeJumpAlong(const TArray<FEntry>& List);

		/**
		 * Has a list be the show's at once, with the track that plays at a place of it.
		 */
		void TakeInPlace(TArray<FEntry>&& List, int32 InPlace);

		/**
		 * Has the list that waits wait for the track at a place, or gives it up where it has none there.
		 */
		void AwaitFirst(int32 InPlace);

		/**
		 * The track that was asked for in place of the one that
		 * plays, or that one with another score, once it is there.
		 */
		TOptional<FTrackLanding> TakePresent();

		/**
		 * The track that was jumped to, once it is there.
		 */
		TOptional<FTrackLanding> TakeJump(bool bIsOver, bool bIsPause);

		/**
		 * Whether the track that comes, or has come, is one that was asked for, under the same score.
		 */
		bool IsComing(const FPerihelionShowTrack& Asked) const;

		/**
		 * Makes the track at a place ready as the one that comes, or none.
		 */
		void Prepare(int32 InPlace);

		/**
		 * The place of the track that comes after the one that plays,
		 * those left out that failed; `INDEX_NONE` without one.
		 */
		int32 NextPlace() const;

		/**
		 * The port; none where nobody serves files to this stage.
		 */
		TOptional<int32> Port;

		/**
		 * What makes sounds and scores ready.
		 */
		FSoundWorker Worker;

		/**
		 * The rate of the output, frames a second; none where there is none.
		 */
		TOptional<int32> SampleRate;

		/**
		 * What holds the track that plays.
		 */
		TUniquePtr<FTrackLoader> Present;

		/**
		 * What holds the one that comes.
		 */
		TUniquePtr<FTrackLoader> Coming;

		/**
		 * The track that plays; none where the built-in show does without one.
		 */
		TOptional<FTrack> PresentTrack;

		/**
		 * The one that comes, once it is ready.
		 */
		TOptional<FTrack> ComingTrack;

		/**
		 * What that was asked for as; none where nothing comes.
		 */
		TOptional<FPerihelionShowTrack> ComingAsked;

		/**
		 * Its place.
		 */
		int32 ComingPlace = INDEX_NONE;

		/**
		 * The list; empty where the built-in show plays without a track.
		 */
		TArray<FEntry> Entries;

		/**
		 * The place of the track that plays.
		 */
		int32 Place = INDEX_NONE;

		/**
		 * Whether that one plays as one that follows another, from its sound's first moment on.
		 */
		bool bDoesFollow = false;

		/**
		 * The list that is being measured.
		 */
		TOptional<FCheck> Check;

		/**
		 * The list that waits for its first track.
		 */
		TOptional<FReplacement> Replacement;

		/**
		 * The jump that waits for its track.
		 */
		TOptional<FTrackJump> Jumping;

		/**
		 * Why the list that was asked for last was not taken.
		 */
		FString Failure;
	};
}
