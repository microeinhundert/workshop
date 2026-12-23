#pragma once

#include "CoreMinimal.h"
#include "DynamicMesh/DynamicMesh3.h"

#include "Crowd/People/FormMesher.h"

/**
 * Lets a garment hang on a body until it rests, by the engine's own cloth solver (Chaos): the folds of a crowd's
 * clothes are what cloth does over these shoulders, once, as the Generator builds the person.
 */
namespace Perihelion::Drape
{
	/**
	 * A cloth and how long it hangs.
	 */
	struct FCloth
	{
		/**
		 * What a square metre weighs, kilograms.
		 */
		double Weight = 0.17;

		/**
		 * How hard it is to bend, in the solver's own unit: a jersey about 1, a denim about 30.
		 */
		double Stiffness = 1.0;

		/**
		 * How far over the body its middle lies, centimetres.
		 */
		double Thickness = 0.3;

		/**
		 * How much of a slide over the body its grip takes, 0 to 1.
		 */
		double Grip = 0.35;

		/**
		 * The height above which it grips the body, centimetres: what carries a top are the shoulders and the chest,
		 * while its hem slides over the hips and falls straight.
		 */
		double GripFrom = 0.0;

		/**
		 * How long it hangs, seconds.
		 */
		double Seconds = 1.5;
	};

	/**
	 * Hangs a sheet on a body. The sheet starts where it is; the pattern it was cut to, a place for each of its
	 * vertices, says how long its threads are, so a pattern larger than the sheet falls into folds and a smaller one
	 * gathers it.
	 */
	void Hang(UE::Geometry::FDynamicMesh3& Sheet, TConstArrayView<FVector> Pattern, const FormMesher::FForm& Body, const FBox& Bounds, const FCloth& Cloth);
}
