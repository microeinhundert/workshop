#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * An LED face that shows less of its picture's light than the walls' master level leaves.
	 */
	struct FScreenHeldFace
	{
		/**
		 * The face, by its place in `ScreenAtlas::Faces()`.
		 */
		int32 Face = 0;

		/**
		 * The share of the light that is let through, 0 to 1.
		 */
		float Held = 1.0f;
	};
}
