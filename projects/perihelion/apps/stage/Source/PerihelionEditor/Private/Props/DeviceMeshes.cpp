#include "Props/DeviceMeshes.h"

#include "PropsLayout.h"

namespace Perihelion::DeviceMeshes
{
	namespace
	{
		/**
		 * The material id of the coated housings.
		 */
		constexpr int32 Body = FinishMaterialId(EFinish::CoatedBody);

		/**
		 * The material id of the machined metal parts: fins, nozzles and screws.
		 */
		constexpr int32 Trim = FinishMaterialId(EFinish::MachinedTrim);

		/**
		 * The material id of the matte parts: vents, feet and the mouths of the nozzles.
		 */
		constexpr int32 Matte = FinishMaterialId(EFinish::Matte);
	}

	FPlanModel LaserProjector()
	{
		FPlanModel Model = FPlanModel::ForProp();
		Model.Block(FVector::ZeroVector, FVector(0.56, 0.31, 0.36), 0.035, Body);
		Model.Block(FVector(0.0, -0.291, 0.0), FVector(0.54, 0.048, 0.29), 0.014, Body);

		for (const double Side : {-1.0, 1.0})
		{
			Model.Block(FVector(0.25 * Side, -0.121, 0.0), FVector(0.032, 0.332, 0.274), 0.012, Matte);
			Model.Drum(FVector(0.266 * Side, -0.035, 0.0), FVector::XAxisVector, 0.04, 0.087, 0.006, Trim);
		}

		Model.Drum(FVector(0.0, 0.0, 0.18), FVector::ZAxisVector, 0.084, 0.057, 0.006, Trim);
		Model.Drum(FVector(0.0, 0.0, 0.208), FVector::ZAxisVector, 0.066, 0.015, 0.002, FinishMaterialId(EFinish::LensGlass));

		for (int32 Slat = 0; Slat < 6; ++Slat)
		{
			Model.Block(FVector(-0.206 + 0.024 * Slat, 0.014, 0.181), FVector(0.015, 0.15, 0.008), 0.003, Matte);
		}

		for (int32 Fin = 0; Fin < 8; ++Fin)
		{
			Model.Block(FVector(0.13 + 0.015 * Fin, 0.0, 0.181), FVector(0.008, 0.16, 0.006), 0.002, Matte);
		}

		return Model;
	}

	FPlanModel Co2Nozzle()
	{
		FPlanModel Model = FPlanModel::ForProp();
		Model.Block(FVector(0.0, 0.039, 0.0), FVector(0.423, 0.078, 0.373), 0.02, Matte);

		for (const double Side : {-1.0, 1.0})
		{
			Model.Drum(FVector(0.17 * Side, 0.086, 0.0), FVector::YAxisVector, 0.018, 0.022, 0.003, Trim);
		}

		Model.Drum(FVector(0.0, 0.15, 0.0), FVector::YAxisVector, 0.14, 0.3, 0.01, Body);

		for (int32 Fin = 0; Fin < 5; ++Fin)
		{
			Model.Drum(FVector(0.0, 0.12 + 0.034 * Fin, 0.0), FVector::YAxisVector, 0.15, 0.014, 0.004, Trim);
		}

		Model.Drum(FVector(0.0, 0.31, 0.0), FVector::YAxisVector, 0.092, 0.03, 0.005, Trim);
		Model.Drum(FVector(0.0, 0.332, 0.0), FVector::YAxisVector, 0.073, 0.018, 0.004, Matte);
		return Model;
	}

	FPlanModel PyroJet()
	{
		// The side rails are taller than the body: they stand on the deck beside it and rise above its top.
		constexpr double RailHeight = 0.336;

		FPlanModel Model = FPlanModel::ForProp();
		Model.Block(FVector::ZeroVector, FVector(0.46, PropsLayout::PyroJetHeight, 0.38), 0.03, Body);

		for (const double Side : {-1.0, 1.0})
		{
			Model.Block(FVector(0.207 * Side, (RailHeight - PropsLayout::PyroJetHeight) / 2.0, 0.0), FVector(0.048, RailHeight, 0.401), 0.015, Body);

			for (int32 Vent = 0; Vent < 5; ++Vent)
			{
				Model.Block(FVector(0.119 * Side, 0.087 - 0.041 * Vent, 0.191), FVector(0.11, 0.015, 0.012), 0.004, Matte);
			}

			Model.Drum(FVector(0.18 * Side, 0.168, -0.147), FVector::YAxisVector, 0.013, 0.014, 0.002, Trim);
		}

		Model.Drum(FVector(0.0, 0.176, 0.0), FVector::YAxisVector, 0.085, 0.052, 0.006, Trim);
		Model.Drum(FVector(0.0, 0.205, 0.0), FVector::YAxisVector, 0.064, 0.01, 0.002, Matte);
		return Model;
	}
}
