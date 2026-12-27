#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * Where a value lies between two entries of a list.
	 */
	struct FBetween
	{
		/**
		 * The entry it comes from.
		 */
		int32 From = 0;

		/**
		 * The entry it goes to.
		 */
		int32 To = 0;

		/**
		 * How far it has gone, 0 to 1.
		 */
		double Share = 0.0;
	};
}
