#pragma once

#include "CoreMinimal.h"
#include "UObject/WeakObjectPtr.h"

#include "HallSound/SoundCue.h"

class UPerihelionHallSoundComponent;

namespace Perihelion
{
	class FDesk;

	/**
	 * Keeps the opening's sound and its light together. The desk decides what plays: the sound starts, stops and jumps
	 * with it. While the opening plays, the sound decides how fast: the desk moves on to the moment that is heard, by
	 * the audio device's clock, since an ear hears a skip in the sound and no eye sees a frame that is a millisecond
	 * longer. Sound that does not come, or stops coming, is given up, and the light plays on by the world's time.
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
		 * How far the light may be off the sound, seconds, before it is brought to it at once: a frame of a 30p
		 * picture.
		 */
		static constexpr double JumpsFrom = 1.0 / 30.0;

		/**
		 * How much of a smaller error a frame takes back, a share of it.
		 */
		static constexpr double CorrectsBy = 0.1;

		/**
		 * Plays cues on the opening's clock over a component that is open.
		 */
		FSoundConductor(UPerihelionHallSoundComponent& Sound, TArray<FSoundCue> Cues);

		/**
		 * Has the sound follow what the desk does, and answers how far the desk is to move on in a frame that lasted
		 * some seconds of the world's.
		 */
		double Follow(const FDesk& Desk, double WorldSeconds);

		/**
		 * How far the light moves on in a frame, seconds, from the moment it stands at to stay with the one that is
		 * heard: by the frame's own length and a little of what it is off, or all the way where it is far off. It never
		 * goes back.
		 */
		static double StepToward(double Heard, double Light, double WorldSeconds);

	private:
		/**
		 * How far the desk is to move on in a frame of an opening whose sound plays.
		 */
		double StepWithSound(double Light, double WorldSeconds);

		/**
		 * What plays it. The stage owns both.
		 */
		TWeakObjectPtr<UPerihelionHallSoundComponent> Sound;

		/**
		 * What is heard in the opening.
		 */
		TArray<FSoundCue> Cues;

		/**
		 * How often the desk had jumped when the sound last followed it.
		 */
		uint32 Jumps = 0;

		/**
		 * Whether a run of the sound plays, or rings out in the show the opening led into.
		 */
		bool bIsPlaying = false;

		/**
		 * Whether the sound of this run did not come, so the light goes on without it.
		 */
		bool bIsGivenUp = false;

		/**
		 * The moment that was heard as the last frame was made, seconds; none until the run is heard.
		 */
		TOptional<double> LastHeard;

		/**
		 * For how long nothing new has been heard, seconds.
		 */
		double Waited = 0.0;
	};
}
