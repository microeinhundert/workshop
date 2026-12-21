#include "Props/SoloSetMeshes.h"

#include "PropsLayout.h"
#include "VenueLayout.h"

namespace Perihelion::SoloSetMeshes
{
	FPlanModel Steel()
	{
		FPlanModel Model = FPlanModel::ForProp();

		for (const double Side : {-1.0, 1.0})
		{
			Model.Block(FVector(12.48 * Side, -9.71, 0.0), FVector(1.52, 0.14, 1.4), 0.02, static_cast<int32>(ESoloSteel::Black));
			Model.Block(FVector(12.48 * Side, -0.26, 0.0), FVector(0.81, 0.139, 0.74), 0.015, static_cast<int32>(ESoloSteel::Metal));
		}

		return Model;
	}

	FPlanModel Deck()
	{
		FPlanModel Model = FPlanModel::ForProp();
		Model.Plane(FVector2D(50.0, 45.0), FTransform(FQuat(FVector::XAxisVector, -UE_HALF_PI), FVector(0.0, VenueLayout::DeckTop, 0.0)), 0, 50, 45);
		return Model;
	}
}
