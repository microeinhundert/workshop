#include "Props/PixelTubeMesh.h"

#include "Finish.h"
#include "PixelLines.h"

namespace Perihelion::PixelTubeMesh
{
	namespace
	{
		using namespace PixelLines;

		/**
		 * The material id of the profile, its caps and the brackets.
		 */
		constexpr int32 Coat = FinishMaterialId(EFinish::CoatedBody);

		/**
		 * The material id of the batten and the lead.
		 */
		constexpr int32 Matte = FinishMaterialId(EFinish::Matte);

		/**
		 * The material id of the brackets' bolts and the lead's plugs.
		 */
		constexpr int32 Trim = FinishMaterialId(EFinish::MachinedTrim);

		/**
		 * How long a tube is, metres.
		 */
		constexpr double TubeLength = 1.0;

		/**
		 * The top of the profile over the diffuser's middle, metres.
		 */
		constexpr double ProfileTop = TubeHeight - DiffuserWidth / 2.0;

		/**
		 * The thickness of the plate that closes each end of a tube, metres: two make the joint.
		 */
		constexpr double CapThickness = JointWidth / 2.0;
	}

	FPlanModel Body()
	{
		FPlanModel Model = FPlanModel::ForProp();
		Model.Block(FVector(0.0, ProfileTop - ProfileHeight / 2.0, 0.0), FVector(ProfileWidth, ProfileHeight, TubeLength), 0.001, Coat);
		Model.Block(FVector(0.0, BattenTop - BattenHeight / 2.0, 0.0), FVector(BattenWidth, BattenHeight, TubeLength), 0.0015, Matte);

		for (const double End : {-1.0, 1.0})
		{
			Model.Drum(FVector(0.0, 0.0, End * (TubeLength - CapThickness) / 2.0), FVector::ZAxisVector, DiffuserWidth / 2.0 + 0.0008, CapThickness, 0.0005, Coat);

			// The bracket: a clip round the profile, bolted up through the batten.
			const double Z = End * TubeLength / 4.0;
			Model.Block(FVector(0.0, (ProfileTop + BattenTop - BattenHeight) / 2.0, Z), FVector(ProfileWidth + 0.012, BattenTop - BattenHeight - ProfileTop, 0.04), 0.001, Coat);

			for (const double Hand : {-1.0, 1.0})
			{
				Model.Block(FVector(Hand * (ProfileWidth / 2.0 + 0.003), ProfileTop - ProfileHeight / 2.0 + 0.003, Z), FVector(0.005, ProfileHeight - 0.004, 0.04), 0.001, Coat);
			}

			Model.Drum(FVector(0.0, BattenTop + 0.003, Z), FVector::YAxisVector, 0.007, 0.006, 0.001, Trim);
		}

		// The lead beside the bolts, a plug at the joint, and the clip that holds it.
		Model.Rod(FVector(0.011, BattenTop + 0.0045, -TubeLength / 2.0), FVector(0.011, BattenTop + 0.0045, TubeLength / 2.0), 0.0045, Matte);
		Model.Rod(FVector(0.011, BattenTop + 0.0065, -0.47), FVector(0.011, BattenTop + 0.0065, -0.405), 0.0065, Trim);
		Model.Block(FVector(0.011, BattenTop + 0.0055, 0.05), FVector(0.014, 0.011, 0.012), 0.001, Coat);

		return Model;
	}

	FPlanModel Face()
	{
		FPlanModel Model = FPlanModel::ForProp();
		const double End = TubeLength / 2.0 - CapThickness;
		Model.Rod(FVector(0.0, 0.0, -End), FVector(0.0, 0.0, End), DiffuserWidth / 2.0, 0);

		return Model;
	}
}
