#pragma once

#include "Containers/TripleBuffer.h"
#include "CoreMinimal.h"
#include "RHIFwd.h"
#include "RHIResources.h"

namespace Perihelion
{
	struct FShowMoment;

	/**
	 * How long a picture takes from the moment the desk settles what it shows until it is seen, told for each picture
	 * from those before it. Where the graphics processor is what the stage waits for, some pictures are always on their
	 * way, which takes longer than any sound does, so the light has to go ahead by it. The pace of the pictures changes
	 * with the look, above all just before a drop, and a mean over more of them would have its first strobe come late.
	 */
	class FPictureDelay : public TSharedFromThis<FPictureDelay>
	{
	public:
		/**
		 * The longest picture that is believed, seconds: one that took longer was held up by something else.
		 */
		static constexpr double LongestSeconds = 0.5;

		/**
		 * Over how many pictures the pace is taken: fewer follow a change sooner, and more move the light more evenly.
		 */
		static constexpr int32 PacePictures = 3;

		/**
		 * Starts to measure, for as long as what it gives is kept.
		 */
		static TSharedRef<FPictureDelay> Measure();

		/**
		 * Whether each picture is written to the log, for `stage sync pictures` to read: with
		 * `-LogCmds="LogPerihelionPictures Verbose"`, and not without.
		 */
		static bool IsLogged();

		/**
		 * Says that the desk settles the next picture now. On the game thread, once a frame.
		 */
		void Settle();

		/**
		 * Writes to the log which moment the picture that was settled last shows, and which one is heard as it is,
		 * seconds of the opening's clock; none where nothing is heard. On the game thread, once the desk has moved on.
		 */
		void LogShown(const FShowMoment& Shown, TOptional<double> Heard) const;

		/**
		 * How long the picture that was settled last is expected to take until it is
		 * seen, seconds, and half of how long it then stands, since what falls
		 * between two pictures is seen with the later one. 0 until the pace is known.
		 */
		double Seconds() const;

		/**
		 * The same for a picture that is settled at a moment of a clock, seconds, where the last one that is done was
		 * so at another and some are on their way, this one among them: each is done a pace after the one before it.
		 */
		static double Expect(double LastDoneAt, double Pace, uint64 OnTheWay, double Now);

		/**
		 * How long after one picture the next is done, seconds, from when the last ones
		 * were, the oldest first: the mean of the last few. 0 where there are fewer.
		 */
		static double PaceOf(TConstArrayView<double> DoneAt);

	private:
		/**
		 * A picture on its way.
		 */
		struct FPicture
		{
			/**
			 * What the graphics processor passes once it is done with it.
			 */
			FGPUFenceRHIRef Done;

			/**
			 * The engine's number of the frame.
			 */
			uint64 Frame = 0;
		};

		/**
		 * The last picture that is done.
		 */
		struct FDone
		{
			/**
			 * The engine's number of its frame.
			 */
			uint64 Frame = 0;

			/**
			 * When it was, seconds of the machine's clock.
			 */
			double At = 0.0;

			/**
			 * The pace of the pictures up to it, seconds; 0 while it is not known.
			 */
			double Pace = 0.0;
		};

		/**
		 * Marks the end of the frame that was settled last for the graphics processor. On the rendering thread.
		 */
		void EndFrame();

		/**
		 * Takes the time of the pictures that are done. On the rendering thread.
		 */
		void TakeDone();

		/**
		 * The pictures on their way, the oldest first. The rendering thread's.
		 */
		TArray<FPicture> Pictures;

		/**
		 * The picture that is rendered, which nothing marks the end
		 * of yet; none once it is marked. The rendering thread's.
		 */
		TOptional<FPicture> Rendered;

		/**
		 * When the last pictures were done, seconds, as many as the pace is taken from. The rendering thread's.
		 */
		TArray<double> DoneAt;

		/**
		 * The last one, from the rendering thread to the game thread.
		 */
		TTripleBuffer<FDone> LastDone{FDone()};

		/**
		 * When the desk settled the last picture, seconds; none before the first. The game thread's.
		 */
		TOptional<double> LastSettledAt;

		/**
		 * How long that one is expected to take, seconds. The game thread's.
		 */
		double Expected = 0.0;
	};
}
