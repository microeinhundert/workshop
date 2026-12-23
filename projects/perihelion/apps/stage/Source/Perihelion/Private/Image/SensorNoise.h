#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * How much noise lies in a picture's tones, each a standard deviation as a share of the tone's own light.
	 */
	struct FPictureNoise
	{
		/**
		 * In the shadows, two stops under a grey card and darker.
		 */
		double Shadows = 0.0;

		/**
		 * In the middle tones, from a grey card up.
		 */
		double Midtones = 0.0;

		/**
		 * In the highlights, at white and over it.
		 */
		double Highlights = 0.0;
	};

	/**
	 * The noise of a broadcast camera's picture at a sensitivity: the electronics', which its gain raises as it raises
	 * the light, and the light's own, which arrives in single photons and grows by the root of it. So it is mostly in
	 * the shadows, and in the shadows most at the most gain
	 * (`projects/perihelion/docs/research/key-light-and-camera.md#what-noise-a-camera-shows-at-its-gain`).
	 */
	namespace SensorNoise
	{
		/**
		 * The noise at a tone, a standard deviation as a share of white. The tone is a share of white too, 1 where a
		 * surface of 2^EV100 nits shows.
		 */
		double Deviation(double Tone, double Iso);

		/**
		 * The noise of a camera's picture at a sensitivity, ISO.
		 */
		FPictureNoise At(double Iso);

		/**
		 * The faint grain of the Views that stand for a person, whose eye has no gain: one for every tone.
		 */
		FPictureNoise OfAnEye();
	}
}
