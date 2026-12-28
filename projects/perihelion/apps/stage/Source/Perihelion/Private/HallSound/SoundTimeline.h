#pragma once

#include "CoreMinimal.h"

#include "HallSound/SoundCue.h"

namespace Perihelion
{
	/**
	 * The sound of a stretch of the opening as its samples: cues on the opening's clock, played from any moment of it.
	 * A moment sounds the same played to and jumped to, and no start, stop or jump clicks: what sounds already where a
	 * run starts fades in, and what a run is ended in fades out. It knows nothing of the engine's audio and is driven
	 * by one thread at a time.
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
		 * Plays cues from a moment of the opening on, seconds, in place of what plays.
		 */
		void Play(TArray<FSoundCue> Cues, double Seconds);

		/**
		 * Ends what plays.
		 */
		void Stop();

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
			TArray<FSoundCue> Cues;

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
		 * The end of what played before, faded out already: the frames of it still to be heard, from `EndingNext` on.
		 */
		TArray<float> Ending;

		/**
		 * The sample of `Ending` that is heard next.
		 */
		int32 EndingNext = 0;
	};
}
