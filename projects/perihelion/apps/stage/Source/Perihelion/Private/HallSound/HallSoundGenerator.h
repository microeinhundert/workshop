#pragma once

#include "Sound/SoundGenerator.h"

#include "HallSound/SoundLine.h"
#include "HallSound/SoundTimeline.h"

class FAudioDevice;

namespace Perihelion
{
	/**
	 * What the audio device asks for the hall's sound, one of its blocks at a time, on its own thread: takes the latest
	 * order where one came since the last block, renders the timeline and says where on the device's clock it stands.
	 * It takes no memory as it renders and gives none back.
	 */
	class FHallSoundGenerator final : public ISoundGenerator
	{
	public:
		/**
		 * Renders for a device that outlives it, over the line to the game thread.
		 */
		FHallSoundGenerator(const FSoundGeneratorInitParams& Parameters, const FAudioDevice& Device, const TSharedRef<FSoundLine>& Line);

		/**
		 * Renders the next samples.
		 */
		int32 OnGenerateAudio(float* OutAudio, int32 NumSamples) override;

		/**
		 * One block of the device's, so that every call begins where the device's clock stands.
		 */
		int32 GetDesiredNumSamplesToRenderPerCallback() const override;

		/**
		 * The left and the right.
		 */
		int32 GetNumChannels() const override;

	private:
		/**
		 * The device whose clock the readings are of.
		 */
		const FAudioDevice& Device;

		/**
		 * The way to and from the game thread. It outlives the timeline, whose sheet it holds.
		 */
		TSharedRef<FSoundLine> Line;

		/**
		 * What is heard.
		 */
		FSoundTimeline Timeline;

		/**
		 * The number of the last run it started.
		 */
		uint32 Run = 0;

		/**
		 * How many frames a block of the device has.
		 */
		int32 BlockFrames;
	};
}
