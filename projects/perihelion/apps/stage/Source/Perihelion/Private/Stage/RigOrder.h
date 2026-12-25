#pragma once

#include "RigLayout.h"
#include "Stage/RigPlace.h"

/**
 * The one order of each row of heads and each bank of projectors, which an entry's `Index` and its selection count
 * along: line after line from the audience's left, and within a line from the audience's left or from the floor up.
 */
namespace Perihelion::RigOrder
{
	/**
	 * The heads of a group.
	 */
	TConstArrayView<FRigPlace> HeadsOf(EFixtureGroup Group);

	/**
	 * The projectors of a bank: each of a pair of the stage is a cell of one line, and each gap column is a line.
	 */
	TConstArrayView<FRigPlace> ProjectorsOf(ELaserBank Bank);
}
