#pragma once

#include "PerihelionScreenSurfaces.h"
#include "RigLayout.h"
#include "Stage/RigPlace.h"

/**
 * The one order of each row of heads, each bank of projectors and each group of LED panels, which an entry's `Index`
 * and its selection count along: line after line from the audience's left, and within a line from the audience's left,
 * from the floor up or from the stage out into the hall.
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

	/**
	 * The LED panels of a group, by their places in `ScreenPanels::All()`: those at one place across the stage are a
	 * line, in the order of that list, and a flown batten's cell is its bank, 0 for every other panel.
	 */
	TConstArrayView<FRigPlace> PanelsOf(EPerihelionScreenSurfaces Surfaces);
}
