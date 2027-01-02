#pragma once

#include "CoreMinimal.h"

class FAudioDevice;

namespace Perihelion
{
	/**
	 * Keeps the audio device of a run that nobody hears (`-NonRealtimeAudio`) in the
	 * machine's time, as an output that is heard is. The engine has such a device render a
	 * thirtieth of a second for each picture, however long it took, so a show that
	 * follows its sound would play at a third of its speed at ten pictures a second.
	 */
	class FUnheardOutput
	{
	public:
		/**
		 * Takes over when a device renders. It has to be one without hardware.
		 */
		explicit FUnheardOutput(FAudioDevice& Device);

		/**
		 * What keeps a device in time; none for one that is heard, and for one whose sound a check or a capture reads.
		 */
		static TSharedPtr<FUnheardOutput> Of(FAudioDevice& Device);

		/**
		 * Renders what an output would have played since the last time, by a clock that says some seconds now.
		 * Nothing the first time. Waits until it is rendered. On the game thread, once a frame.
		 */
		void RenderUntil(double Now);

	private:
		/**
		 * The device, which the world it is heard in keeps for longer than the stage plays.
		 */
		FAudioDevice* Device;

		/**
		 * What the clock said the last time, seconds; none before the first.
		 */
		TOptional<double> RenderedAt;
	};
}
