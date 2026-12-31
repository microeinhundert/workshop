#pragma once

#include "ScreenUse.h"
#include "ShowFrame.h"

namespace Perihelion
{
	/**
	 * The light of the screens as it was measured last, with everything it followed from. A show that stands asks for
	 * the same pictures again and again, and a measurement costs as much as the rest of a frame. Whoever asks for
	 * frames keeps one of its own: one thread at a time may ask it.
	 */
	class FMeasuredPicture
	{
	public:
		/**
		 * The light of the LED panels in a frame (`FShowFrame::Picture`), with its uses over the show's own pictures:
		 * the one measured last where the frame shows what was measured, and a new measurement otherwise.
		 */
		FPanelsLight Of(const FShowFrame& Frame);

	private:
		/**
		 * Where the show stood, which moves the pictures.
		 */
		FShowClock Clock;

		/**
		 * What the show had the panels show, beneath the uses and beside them.
		 */
		FScreenState Show;

		/**
		 * What played it, whose pictures those are.
		 */
		TSharedPtr<const IPlaybackSource> Source;

		/**
		 * The uses, each in the colours its palette had; none where the show had the panels to itself.
		 */
		TArray<FScreenUse> Uses;

		/**
		 * The light of those; empty where none was measured.
		 */
		TOptional<FPanelsLight> Light;
	};
}
