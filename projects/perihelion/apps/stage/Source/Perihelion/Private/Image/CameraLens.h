#pragma once

#include "CoreMinimal.h"

class UCineCameraComponent;

namespace Perihelion
{
	struct FCameraExposure;
	struct FPictureNoise;

	/**
	 * A cine camera exposed as a real one is: the engine takes the picture's brightness from its sensitivity, its
	 * shutter and its aperture, the depth of field from that same aperture, and the noise in its tones from the gain.
	 */
	namespace CameraLens
	{
		/**
		 * Exposes a camera, from the frame it is next drawn in on.
		 */
		void Expose(UCineCameraComponent& Camera, const FCameraExposure& Exposure);

		/**
		 * Lays noise over a camera's picture with the engine's film grain, so much in its shadows, its middle tones and
		 * its highlights.
		 */
		void Grain(UCineCameraComponent& Camera, const FPictureNoise& Noise);

		/**
		 * Stops an exposed camera down to an aperture and makes up for it with its sensitivity, so its picture is sharp
		 * deeper and as bright as before, and no noisier: that gain is a capture's, not a camera's.
		 */
		void StopDown(UCineCameraComponent& Camera, double Aperture);
	}
}
