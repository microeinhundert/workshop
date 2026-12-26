#pragma once

#include "ScreenUse.h"
#include "ShowFrame.h"

namespace Perihelion
{
	/**
	 * The light of the held pictures as it was measured last, with everything it followed from. A show that stands asks
	 * for the same pictures again and again, and a measurement costs as much as the rest of a frame. Whoever asks for
	 * frames keeps one of its own: one thread at a time may ask it.
	 */
	class FMeasuredPicture
	{
	public:
		/**
		 * The mean colour of the LED panels under the uses of a frame (`FShowFrame::Picture`): the one measured last
		 * where the frame shows what was measured, and a new measurement otherwise.
		 */
		FLinearColor Of(const FShowFrame& Frame);

	private:
		/**
		 * Where the score stood, which moves the pictures.
		 */
		FShowClock Clock;

		/**
		 * What the show had the panels show, beneath the uses and beside them.
		 */
		FScreenState Show;

		/**
		 * The uses, each in the colours its palette had.
		 */
		TArray<FScreenUse> Uses;

		/**
		 * The light of those; empty where none was measured.
		 */
		TOptional<FLinearColor> Light;
	};
}
