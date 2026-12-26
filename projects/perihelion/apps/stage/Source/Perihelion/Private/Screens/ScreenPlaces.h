#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * A place of the screens at which their light is taken.
	 */
	struct FScreenPlace
	{
		/**
		 * The LED face, one of `ScreenAtlas::Faces()`.
		 */
		int32 Face = 0;

		/**
		 * Where on it, across and up from its centre, each -1 to 1.
		 */
		FVector2D Within = FVector2D::ZeroVector;

		/**
		 * How much of the screens' whole lit area it answers for, all of them together 1.
		 */
		double Share = 0.0;
	};

	/**
	 * The places the screens' light is taken from, spread over every LED face by its area, so a picture counts for as
	 * much as it lights whichever faces it lies on. A few hundred of the million texels give the mean only where each
	 * reads the picture as fine as its texels show it: widened to the part it answers for, a picture's lines grow or
	 * fade with their mean.
	 */
	namespace ScreenPlaces
	{
		/**
		 * Every place, face by face.
		 */
		TConstArrayView<FScreenPlace> All();
	}
}
