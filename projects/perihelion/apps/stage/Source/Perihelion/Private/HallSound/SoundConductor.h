#pragma once

#include "CoreMinimal.h"
#include "Misc/TVariant.h"
#include "UObject/WeakObjectPtr.h"

#include "HallSound/OpeningVoice.h"
#include "HallSound/SoundCue.h"

class UPerihelionHallSoundComponent;

namespace Perihelion
{
	class FDesk;
	struct FShowMoment;

	/**
	 * Keeps the sound and the light together. The desk decides what plays: the sound starts, stops and jumps with it.
	 * While the opening or a track plays, the sound decides how fast: the desk moves on to the moment that is heard, by
	 * the audio device's clock, since an ear hears a skip in the sound and no eye sees a frame that is a millisecond
	 * longer. Sound that does not come, or stops coming, is given up, and the light plays on by the world's time.
	 *
	 * All of it is counted by one clock, the opening's, on which the show's first beat stands where the opening ends
	 * (`Opening::LengthSeconds`): a track that begins there is heard on from the opening into the show without a seam.
	 * A track is heard at its own speed alone, so a show that plays faster or slower is silent.
	 *
	 * The opening's voice goes with the show it was announced for (`FOpeningVoice`): its parts are laid over the cues
	 * as they come, and any jump of the desk that is not that show's start ends it, with the rest of the sound.
	 */
	class FSoundConductor
	{
	public:
		/**
		 * How long the light waits for a sound that is not heard, seconds, before it plays on without it: longer than
		 * any output takes (`OutputLatency`), and shorter than a viewer wonders at.
		 */
		static constexpr double PatienceSeconds = 0.6;

		/**
		 * How far the light may be off the sound, seconds, before
		 * it is brought to it at once: a frame of a 30p picture.
		 */
		static constexpr double JumpsFrom = 1.0 / 30.0;

		/**
		 * How much of a smaller error a frame takes back, a share of it.
		 */
		static constexpr double CorrectsBy = 0.1;

		/**
		 * How loud a track is, a multiple of its own level: a mastered one peaks at full
		 * scale, and the opening's hit rings over its beginning.
		 */
		static constexpr float TrackGain = 0.4f;

		/**
		 * Plays cues on the opening's clock over a component that is open, which they are laid out on once, here. The
		 * voice of an announcement is asked for at the Launcher's port; without one, none is spoken. A sound that
		 * answers the announcement is laid over the cues once it is known when that ends (`OpeningSound::AnswerAt`).
		 */
		FSoundConductor(UPerihelionHallSoundComponent& Sound, TConstArrayView<FSoundCue> Cues, TOptional<int32> Port = {}, TSharedPtr<const FSoundClip> Answer = nullptr);

		/**
		 * Has the voice of an announcement, by its ID, speak in the opening of the show the desk was just started
		 * with, in place of any before. Nothing is asked for where there is no audio device to hear it from.
		 */
		void Announce(FStringView Id);

		/**
		 * Has the show the desk plays be heard with a track from its first beat on, at the rate of the
		 * output, or with none: from the next frame on, whatever plays then.
		 */
		void PlayTrack(TSharedPtr<const FSoundClip> Clip);

		/**
		 * Has the sound follow what the desk does, and answers how far the desk
		 * is to move on in a frame that lasted some seconds of the world's.
		 */
		double Follow(const FDesk& Desk, double WorldSeconds);

		/**
		 * How far the light moves on in a frame, seconds, from the moment it stands at
		 * to stay with the one that is heard: by the frame's own length and a little
		 * of what it is off, or all the way where it is far off. It never goes back.
		 */
		static double StepToward(double Heard, double Light, double WorldSeconds);

	private:
		/**
		 * How far the desk is to move on in a frame of a run that is waited for or heard.
		 */
		double StepWithSound(double Light, double WorldSeconds);

		/**
		 * Ends the run that plays, if one does.
		 */
		void EndRun();

		/**
		 * Starts the run a moment that plays is heard in, if there is anything
		 * to hear: the opening with the track after it, or the track alone.
		 */
		void StartRun(const FShowMoment& Moment);

		/**
		 * Has the run that plays be heard with the track the desk is played to from here on: without a seam
		 * where the opening plays and the track would start late enough, and as a run of its own elsewhere.
		 */
		void ChangeTrack(const FShowMoment& Moment);

		/**
		 * The cue of the track that is heard; none without one.
		 */
		TArray<FSoundCue> TrackCue() const;

		/**
		 * Lays more of the opening's own over its cues.
		 */
		void LayOver(TConstArrayView<FSoundCue> Cues);

		/**
		 * Lays all that belongs over the opening's cues in place of what lay there: what was said, and the track.
		 */
		void LayAllOver();

		/**
		 * Lays what the voice has ready over the cues, and the answer once it may.
		 */
		void LayVoice(const FShowMoment& Moment);

		/**
		 * Lays the answer over the cues, once a run, as soon as it is settled when the announcement ends.
		 */
		void LayAnswer();

		/**
		 * What plays it. The stage owns both.
		 */
		TWeakObjectPtr<UPerihelionHallSoundComponent> Sound;

		/**
		 * How often the desk had jumped when the sound last followed it.
		 */
		uint32 Jumps = 0;

		/**
		 * Where the desk stood on the sound's clock when the sound last followed it, seconds.
		 */
		double Stood = 0.0;

		/**
		 * The track the show is played to; null without one.
		 */
		TSharedPtr<const FSoundClip> Track;

		/**
		 * The track that is to be heard, or is in the run that plays: that one, at the show's own speed.
		 */
		TSharedPtr<const FSoundClip> Sounding;

		/**
		 * What the voice said and what answered it, as it was laid over the opening's cues in this run.
		 */
		TArray<FSoundCue> Said;

		/**
		 * The voice of the opening that plays.
		 */
		FOpeningVoice Voice;

		/**
		 * What answers it, at the rate of the output; none where there is none to hear.
		 */
		TSharedPtr<const FSoundClip> Answer;

		/**
		 * Whether the answer lies over the cues.
		 */
		bool bIsAnswerLaid = false;

		/**
		 * Whether a voice was announced since the sound last followed
		 * the desk: the jump it then finds is that show's start.
		 */
		bool bIsAnnounced = false;

		/**
		 * No run of the sound plays.
		 */
		struct FSilent
		{
		};

		/**
		 * A run was started and nothing of it is heard yet.
		 */
		struct FWaiting
		{
			/**
			 * For how long it has been waited for, seconds.
			 */
			double Seconds = 0.0;
		};

		/**
		 * A run is heard, or rings out in the show the opening led into.
		 */
		struct FHeard
		{
			/**
			 * The moment that was heard as the last frame was made, seconds.
			 */
			double Moment = 0.0;

			/**
			 * For how long nothing new has been heard, seconds.
			 */
			double Waited = 0.0;
		};

		/**
		 * The sound of the run did not come, so the light goes on without it until the desk starts another.
		 */
		struct FGivenUp
		{
		};

		/**
		 * Where the sound stands, for the light.
		 */
		TVariant<FSilent, FWaiting, FHeard, FGivenUp> State;
	};
}
