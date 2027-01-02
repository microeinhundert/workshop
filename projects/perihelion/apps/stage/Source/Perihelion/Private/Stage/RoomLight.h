#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * One of the lights that can flash a large part of the picture (`FRoomLights`).
	 */
	struct FRoomLight
	{
		/**
		 * What gives a light of the room.
		 */
		enum class EKind : uint8
		{
			/**
			 * A moving head.
			 */
			Head,

			/**
			 * A strobe.
			 */
			Strobe,

			/**
			 * A pixel line.
			 */
			PixelLine,

			/**
			 * The flames, which are one light.
			 */
			Flames,

			/**
			 * A group of LED panels.
			 */
			Panels,
		};

		/**
		 * What gives it.
		 */
		EKind Kind = EKind::Head;

		/**
		 * Which of its kind it is, by its place in the frame; a group of panels by its place in `FPanelsLight`.
		 */
		int32 Index = 0;
	};
}
