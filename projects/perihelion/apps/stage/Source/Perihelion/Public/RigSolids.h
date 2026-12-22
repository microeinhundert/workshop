#pragma once

#include "CoreMinimal.h"

#include "RigLayout.h"
#include "ShowFrame.h"

namespace Perihelion
{
	/**
	 * One solid of the rig that stops a beam: a box in the stage plan, metres.
	 */
	struct PERIHELION_API FRigSolid
	{
		/**
		 * The box's centre and its turn: the turn takes the plan's axes to the box's own.
		 */
		FVector Centre = FVector::ZeroVector;
		FQuat Turn = FQuat::Identity;

		/**
		 * Half its size along its own axes.
		 */
		FVector HalfSize = FVector::ZeroVector;

		/**
		 * How far along a ray (a unit direction) the box's near face lies, metres; none where the ray misses it, starts in it or leaves it
		 * behind.
		 */
		TOptional<double> DistanceAlong(const FVector& Origin, const FVector& Direction) const;
	};

	/**
	 * The rig's steel, screens and cabinets that hang or stand where a laser's beam may cross them, each as the box that holds it: the
	 * trusses with their moving carriers and screens, the ladders' and columns' masts, the PA, the booth and the baffles while they are
	 * flown in. A box truss is taken as solid, which its lattice is not: a beam that would slip between its tubes ends on it too. The
	 * fixtures and the people are left out: a beam passes through them.
	 */
	class PERIHELION_API FRigSolids
	{
	public:
		/**
		 * Builds the solids that never move and makes room for those that do.
		 */
		FRigSolids();

		/**
		 * Hangs the carriers' solids where a frame has them, and the baffles as far down as it lowers them. Allocates nothing.
		 */
		void Pose(const FShowFrame& Frame);

		/**
		 * Every solid that is in the air now.
		 */
		TConstArrayView<FRigSolid> All() const;

	private:
		/**
		 * The solids: those that stand still, then the carriers' (`Carried`), then the baffles.
		 */
		TArray<FRigSolid> Solids;

		/**
		 * A solid of a carrier in the carrier's own frame, and which carrier.
		 */
		struct FCarried
		{
			FRigSolid Solid;
			ECarrier Carrier = ECarrier::Rail;
			int32 CarrierIndex = 0;
		};

		/**
		 * The carriers' solids, in the order they stand in `Solids`.
		 */
		TArray<FCarried> Carried;

		/**
		 * How many solids stand still, and how many are in the air now: the baffles, the last of them, are out of it while flown out.
		 */
		int32 StandingCount = 0;
		int32 ShownCount = 0;
	};
}
