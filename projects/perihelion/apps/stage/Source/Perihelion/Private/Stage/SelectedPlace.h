#pragma once

#include "CoreMinimal.h"

#include "Stage/SpreadPlace.h"

namespace Perihelion
{
	/**
	 * A head or a projector a selection picked.
	 */
	struct FSelectedPlace
	{
		/**
		 * Its place in the rig's list.
		 */
		int32 Id = 0;

		/**
		 * Where it stands in a spread.
		 */
		FSpreadPlace Place;
	};
}
