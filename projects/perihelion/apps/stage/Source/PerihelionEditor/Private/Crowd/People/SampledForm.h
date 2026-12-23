#pragma once

#include "CoreMinimal.h"
#include "Implicit/GridInterpolant.h"
#include "Spatial/DenseGrid3.h"

#include "Crowd/People/FormMesher.h"

namespace Perihelion
{
	/**
	 * A form sampled on a grid, for what asks it more often than the form itself can answer: a mesher walking its
	 * cells, a cloth falling onto it.
	 */
	class FSampledForm
	{
	public:
		/**
		 * Samples a form over a box, in cells of a size, centimetres.
		 */
		FSampledForm(const FormMesher::FForm& Form, const FBox& Bounds, double CellSize);

		/**
		 * How far a point lies outside the form, read between the samples; far outside it beyond the box.
		 */
		double Distance(const FVector& Point) const;

		/**
		 * The way out of it at a point.
		 */
		FVector Out(const FVector& Point) const;

	private:
		/**
		 * What reads between the samples.
		 */
		using FInterpolant = UE::Geometry::TTriLinearGridInterpolant<UE::Geometry::FDenseGrid3f>;

		/**
		 * The samples.
		 */
		UE::Geometry::FDenseGrid3f Grid;

		/**
		 * Reads between them.
		 */
		TUniquePtr<FInterpolant> Between;
	};
}
