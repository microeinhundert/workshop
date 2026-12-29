#pragma once

#include "CoreMinimal.h"

#include "HallSound/SoundCue.h"

namespace Perihelion
{
	/**
	 * The sound of a stretch of the opening as its samples: cues on the opening's clock, played from any moment of it.
	 * A moment sounds the same played to and jumped to, and no start, stop or jump clicks: what sounds already where a
	 * run starts fades in, and what a run is ended in fades out. It knows nothing of the engine's audio and is driven
	 * by one thread at a time. Once made it takes no memory and gives none back, so the thread that renders the sound
	 * can drive it; the sheet it plays is given back by who else holds it (`FSoundLine`).
	 */
	class FSoundTimeline
	{
	public:
		/**
		 * How long a fade lasts, seconds: too short to hear as one, and long enough not to click.
		 */
		static constexpr double FadeSeconds = 0.01;

		/**
		 * How many channels it renders: the left and the right.
		 */
		static constexpr int32 Channels = 2;

		/**
		 * A silent timeline that renders so many frames a second, the rate of every clip it is given.
		 */
		explicit FSoundTimeline(int32 SampleRate);

		/**
		 * Plays a sheet of cues of its own rate from a moment of the opening on, seconds, in place of what plays.
		 */
		void Play(const TSharedRef<const FSoundCueSheet>& Sheet, double Seconds);

		/**
		 * Ends what plays.
		 */
		void Stop();

		/**
		 * Goes on with another sheet where `Stop` has just ended a run, as if it had not: at the frame the run stood
		 * at, without a fade. What both sheets hold alike is heard on without a seam, so the other sheet is one made
		 * of the run's own (`FSoundCueSheet::With`), and what it adds is heard whole where it starts later than that
		 * frame. Does nothing where no run was just ended.
		 */
		void GoOn(const TSharedRef<const FSoundCueSheet>& Sheet);

		/**
		 * Renders the next frames into a buffer, `Channels` samples each, and moves on by them.
		 */
		void Render(TArrayView<float> Out);

		/**
		 * The moment of the opening the next frame stands at, seconds; none where nothing plays. It runs on past the
		 * last cue, until it is stopped.
		 */
		TOptional<double> Moment() const;

	private:
		/**
		 * One run through cues.
		 */
		struct FRun
		{
			/**
			 * What it plays.
			 */
			TSharedRef<const FSoundCueSheet> Sheet;

			/**
			 * The frame of the opening's clock it started at.
			 */
			int64 First = 0;

			/**
			 * The frame it renders next.
			 */
			int64 Next = 0;
		};

		/**
		 * A run that `Stop` has just ended, as far as it is needed to go on with it.
		 */
		struct FEnded
		{
			/**
			 * The frame of the opening's clock it started at.
			 */
			int64 First = 0;

			/**
			 * The frame it would have rendered next.
			 */
			int64 Next = 0;

			/**
			 * The sample of the end before its own that was heard next.
			 */
			int32 EndingNext = 0;
		};

		/**
		 * Adds a run's next frames to a buffer, each cue at its own frame.
		 */
		void Add(const FRun& Run, TArrayView<float> Out) const;

		/**
		 * How many frames a second holds.
		 */
		int32 SampleRate;

		/**
		 * How many frames a fade lasts.
		 */
		int32 FadeFrames;

		/**
		 * What plays.
		 */
		TOptional<FRun> Playing;

		/**
		 * The run that was ended last, until anything else happens.
		 */
		TOptional<FEnded> Ended;

		/**
		 * The end of what played before, faded out already, a fade long: the samples of it still to be heard are those
		 * from `EndingNext` on.
		 */
		TArray<float> Ending;

		/**
		 * Where the next end is faded out, as long as `Ending`, which it then takes the place of.
		 */
		TArray<float> Fading;

		/**
		 * The sample of `Ending` that is heard next.
		 */
		int32 EndingNext;
	};
}
