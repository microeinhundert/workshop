#pragma once

#include "CoreMinimal.h"

class UCineCameraComponent;

namespace Perihelion
{
	struct FCameraExposure;

	/**
	 * A cine camera exposed as a real one is: the engine takes the picture's brightness from its sensitivity, its
	 * shutter and its aperture, and the depth of field from that same aperture.
	 */
	namespace CameraLens
	{
		/**
		 * Exposes a camera, from the frame it is next drawn in on.
		 */
		void Expose(UCineCameraComponent& Camera, const FCameraExposure& Exposure);

		/**
		 * Stops an exposed camera down to an aperture and makes up for it with its sensitivity, so its picture is sharp
		 * deeper and as bright as before.
		 */
		void StopDown(UCineCameraComponent& Camera, double Aperture);
	}
}
