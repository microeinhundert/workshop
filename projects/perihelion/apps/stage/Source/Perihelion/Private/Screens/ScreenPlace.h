#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * One of the places on the LED faces that the light of all of them is taken from.
	 */
	struct FScreenPlace
	{
		/**
		 * The face, by its place in `ScreenAtlas::Faces()`.
		 */
		int32 Face = 0;

		/**
		 * Where on it, across and up from its centre, each -1 to 1.
		 */
		FVector2D Within = FVector2D::ZeroVector;

		/**
		 * The part of all the lit area it answers for; those of every place together are 1.
		 */
		double Share = 0.0;
	};
}
