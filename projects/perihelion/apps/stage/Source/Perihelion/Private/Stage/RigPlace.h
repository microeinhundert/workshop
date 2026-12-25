#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * A head or a projector in the order a selection counts it.
	 */
	struct FRigPlace
	{
		/**
		 * Its place in the rig's list (`RigLayout::Fixtures()`, `RigLayout::LaserProjectors()`).
		 */
		int32 Id = 0;

		/**
		 * The line it stands in, from 0 at the audience's left.
		 */
		int32 Line = 0;

		/**
		 * Its place in the line, from 0: from the audience's left, or from the floor up.
		 */
		int32 Cell = 0;
	};
}
