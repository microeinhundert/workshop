#pragma once

#include "PerihelionFixture.h"
#include "PerihelionLaser.h"
#include "Stage/RigPlace.h"

/**
 * The heads and projectors an entry names, in the order its selection counts them (`RigOrder`).
 */
namespace Perihelion::NamedPlaces
{
	/**
	 * The heads an entry names: one by its id or by its group and index, or its whole group; none where it names no
	 * head of the rig.
	 */
	TArray<FRigPlace> HeadsOf(const FPerihelionFixture& Entry);

	/**
	 * The projectors an entry names: its bank's and gap's where either is set, else its index's; none where it names no
	 * projector of the rig.
	 */
	TArray<FRigPlace> ProjectorsOf(const FPerihelionLaser& Entry);
}
