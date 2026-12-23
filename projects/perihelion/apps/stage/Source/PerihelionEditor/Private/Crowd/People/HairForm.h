#pragma once

#include "CoreMinimal.h"

#include "Crowd/People/HeadForm.h"

/**
 * The hair of a head as locks: each a ribbon that grows from the scalp the way its cut lets it, over the head and the
 * shoulders, never through them. The Generator lays a card along each, textured with strands.
 */
namespace Perihelion::HairForm
{
	/**
	 * The way a cut's hair lies.
	 */
	enum class EFlow : uint8
	{
		/**
		 * Out from the whorl at the back of the crown, forward over the forehead.
		 */
		Crown,

		/**
		 * To both sides of a parting.
		 */
		Parted,

		/**
		 * Back from the forehead to where it is tied.
		 */
		Tied,
	};

	/**
	 * A cut.
	 */
	struct FCut
	{
		/**
		 * The way it lies.
		 */
		EFlow Flow = EFlow::Crown;

		/**
		 * How many locks it has.
		 */
		int32 Locks = 2600;

		/**
		 * How long the locks on the crown are, centimetres.
		 */
		double Length = 5.0;

		/**
		 * How long those at the sides and the nape are.
		 */
		double SideLength = 2.0;

		/**
		 * How far a lock's length strays from its neighbours', a share.
		 */
		double Raggedness = 0.25;

		/**
		 * How far the roots stand up from the scalp, degrees.
		 */
		double Lift = 35.0;

		/**
		 * How far the hair over the forehead is swept up and to the left, 0 (it falls forward) to 1.
		 */
		double Sweep = 0.0;

		/**
		 * How far the hair stands off the skull, centimetres: its body.
		 */
		double Volume = 1.2;

		/**
		 * How soon a lock falls, a share of its way that gravity turns each centimetre.
		 */
		double Fall = 0.15;

		/**
		 * How far a lock waves to its sides, centimetres.
		 */
		double Wave = 0.15;

		/**
		 * The length of a wave, centimetres.
		 */
		double WaveLength = 6.0;

		/**
		 * A lock's width, centimetres.
		 */
		double Width = 0.7;

		/**
		 * Where the parting runs, centimetres to the left of the middle.
		 */
		double Parting = 2.5;

		/**
		 * How far the hairline has drawn back from the forehead, centimetres.
		 */
		double Receding = 0.0;

		/**
		 * Where the hair is tied, in the head's frame, centimetres.
		 */
		FVector Tie = FVector(0.0, -10.5, 3.5);

		/**
		 * How long the tail is below the tie, centimetres: 0 winds the hair into a bun there.
		 */
		double Tail = 24.0;
	};

	/**
	 * A lock: a ribbon through points in the head's frame.
	 */
	struct FLock
	{
		/**
		 * Where it runs, root to tip, centimetres.
		 */
		TArray<FVector> Points;

		/**
		 * The way its broad side faces at each point.
		 */
		TArray<FVector> Facings;

		/**
		 * Its width at its broadest, centimetres.
		 */
		double Width = 0.7;

		/**
		 * How deep under the outer hair it lies, 0 (on top) to 1 (on the scalp), which the light reaches less;
		 * more where hair is too fine to shine, as a brow's.
		 */
		double Depth = 0.0;

		/**
		 * A draw of 0 to 1 that tells it from its neighbours: its shade and which strands of the texture it shows.
		 */
		double Draw = 0.0;
	};

	/**
	 * How far a point lies outside what hair falls on, centimetres, in the head's frame: the head, the clothed
	 * shoulders.
	 */
	using FObstacle = TFunction<double(const FVector& Point)>;

	/**
	 * Grows a cut on a head, the same for the same seed.
	 */
	TArray<FLock> Grow(const FCut& Cut, const HeadForm::FShape& Head, const FObstacle& Obstacle, int32 Seed);
}
