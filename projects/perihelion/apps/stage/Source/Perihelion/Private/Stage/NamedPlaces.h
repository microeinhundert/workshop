#pragma once

#include "PerihelionFixture.h"
#include "PerihelionLaser.h"
#include "PerihelionPixelLine.h"
#include "PerihelionStrobe.h"
#include "Stage/RigPlace.h"

/**
 * What of the rig an entry of a command names: heads and projectors in the order
 * its selection counts them (`RigOrder`), strobes and tubes in the frame's.
 */
namespace Perihelion::NamedPlaces
{
	/**
	 * The heads an entry names: one by its id or by its group and index,
	 * or its whole group; none where it names no head of the rig.
	 */
	TArray<FRigPlace> HeadsOf(const FPerihelionFixture& Entry);

	/**
	 * The projectors an entry names: its bank's and gap's where either is
	 * set, else its index's; none where it names no projector of the rig.
	 */
	TArray<FRigPlace> ProjectorsOf(const FPerihelionLaser& Entry);

	/**
	 * The strobes an entry names (`FShowFrame::Strobes`): one by its index, or
	 * those of the row and the column it gives, the whole field where it gives none.
	 */
	TArray<int32> StrobesOf(const FPerihelionStrobe& Entry);

	/**
	 * The tubes an entry names (`FShowFrame::PixelTubes`): on the line it gives, or on
	 * every line, those with their middle in the stretch it gives, or all along it.
	 */
	TArray<int32> TubesOf(const FPerihelionPixelLine& Entry);
}
