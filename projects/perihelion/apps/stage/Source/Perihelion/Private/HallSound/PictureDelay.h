#pragma once

#include "CoreMinimal.h"
#include "RHIFwd.h"
#include "RHIResources.h"

#include <atomic>

namespace Perihelion
{
	struct FShowMoment;

	/**
	 * How long a picture takes from the moment the desk settles what it shows until it is seen, measured as the stage
	 * runs. Where the graphics processor is what the stage waits for, some pictures are always on their way, which
	 * took 280 ms on an M2 Max at 1280 by 720: far more than any sound does, so the light has to go ahead by it.
	 */
	class FPictureDelay : public TSharedFromThis<FPictureDelay>
	{
	public:
		/**
		 * The longest picture that is believed, seconds: one that took longer was held up by something else.
		 */
		static constexpr double LongestSeconds = 0.5;

		/**
		 * How much of what a picture took goes into what the next is expected to, a share of it, once there
		 * are enough: a second or two of pictures count, so the light does not follow a single slow one.
		 */
		static constexpr double Share = 0.05;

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
		 * How long the next picture is expected to take until it is seen, seconds, and half of how long it then stands,
		 * since what falls between two pictures is seen with the later one. 0 until the first is done.
		 */
		double Seconds() const;

		/**
		 * What is expected after one more measured value, seconds, where some were measured before:
		 * the mean of the first ones, which a slow one as the stage starts is soon lost in, and
		 * from each later one its share. What is too long to be believed counts as the longest.
		 */
		static double Expect(double Expected, double Measured, int32 Before);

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
			 * When the desk settled it, seconds of the machine's clock.
			 */
			double SettledAt = 0.0;

			/**
			 * The engine's number of the frame, by which the log's lines of a picture find each other.
			 */
			uint64 Frame = 0;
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
		 * How long a picture takes, seconds; 0 until one is done. Written by the rendering thread.
		 */
		std::atomic<double> Taken = 0.0;

		/**
		 * How many pictures are done. The rendering thread's.
		 */
		int32 TakenBefore = 0;

		/**
		 * When the desk settled the last picture, seconds; none before the first. The game thread's.
		 */
		TOptional<double> LastSettledAt;

		/**
		 * How long a picture stands until the next, seconds. The game thread's.
		 */
		double Stands = 0.0;

		/**
		 * How many pictures have stood. The game thread's.
		 */
		int32 StoodBefore = 0;
	};
}
