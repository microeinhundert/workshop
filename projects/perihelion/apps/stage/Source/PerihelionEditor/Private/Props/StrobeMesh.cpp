#include "Props/StrobeMesh.h"

#include "Finish.h"
#include "HallLayout.h"
#include "StrobeField.h"

namespace Perihelion::StrobeMesh
{
	namespace
	{
		using namespace StrobeField;

		/**
		 * The material id of the coated housing, bracket and clamps.
		 */
		constexpr int32 Coat = FinishMaterialId(EFinish::CoatedBody);

		/**
		 * The material id of the fins, the fans' wells and the leads.
		 */
		constexpr int32 Matte = FinishMaterialId(EFinish::Matte);

		/**
		 * The material id of the bolts, the hand wheels' hubs, the plugs and the safety wire.
		 */
		constexpr int32 Trim = FinishMaterialId(EFinish::MachinedTrim);

		/**
		 * The material id of the fans' guards.
		 */
		constexpr int32 Grille = FinishMaterialId(EFinish::FineGrille);

		/**
		 * The size of the head across the hall, metres.
		 */
		constexpr double HeadWidth = 0.444;

		/**
		 * Its size along the hall, metres.
		 */
		constexpr double HeadDepth = 0.23;

		/**
		 * How far off the middle the bracket's arms stand, metres.
		 */
		constexpr double ArmOffset = HeadWidth / 2.0 + 0.014;

		/**
		 * The underside of the beam over the axis, metres.
		 */
		constexpr double BeamUnderside = HallLayout::GridUnderside - AxisHeight;

		/**
		 * Half the beam's width, metres.
		 */
		constexpr double BeamEdge = HallLayout::RiggingBeamSize / 2.0;

		/**
		 * The height of the bracket's crossbar, metres over the axis.
		 */
		constexpr double Crossbar = 0.285;

		/**
		 * How the head turns from straight down to where it looks.
		 */
		FTransform Tilted()
		{
			return FTransform(FQuat::FindBetweenNormals(-FVector::YAxisVector, Beam()));
		}

		/**
		 * The head looking straight down: a flat housing with a raised rim round its face, cooling fins over its back
		 * and two fans among them, and the plugs at its rear.
		 */
		FPlanModel Head()
		{
			FPlanModel Model = FPlanModel::ForProp();
			constexpr double Front = -FaceReach;
			Model.Block(FVector(0.0, Front / 2.0 + 0.015, 0.0), FVector(HeadWidth, -Front - 0.034, HeadDepth), 0.008, Coat);

			// The rim the face lies in, 7 mm deep.
			constexpr double Side = (HeadWidth - FaceWidth) / 2.0;
			constexpr double End = (HeadDepth - FaceDepth) / 2.0;

			for (const double Hand : {-1.0, 1.0})
			{
				Model.Block(FVector(Hand * (FaceWidth + Side) / 2.0, Front + 0.004, 0.0), FVector(Side, 0.022, HeadDepth), 0.003, Coat);
				Model.Block(FVector(0.0, Front + 0.004, Hand * (FaceDepth + End) / 2.0), FVector(FaceWidth + 0.004, 0.022, End), 0.003, Coat);
			}

			// The fins, and a well with a fan's guard on either side of the middle.
			constexpr int32 Fins = 25;

			for (int32 Fin = 0; Fin < Fins; ++Fin)
			{
				const double X = FMath::Lerp(-0.2, 0.2, static_cast<double>(Fin) / (Fins - 1));
				Model.Block(FVector(X, 0.022, 0.0), FVector(0.0025, 0.05, HeadDepth - 0.03), 0.0008, Matte);
			}

			for (const double Hand : {-1.0, 1.0})
			{
				const FVector Fan(Hand * 0.1, 0.055, 0.0);
				Model.Drum(Fan, FVector::YAxisVector, 0.05, 0.02, 0.002, Matte);
				Model.Drum(Fan + FVector(0.0, 0.0105, 0.0), FVector::YAxisVector, 0.046, 0.002, 0.0005, Grille);
				Model.Drum(Fan + FVector(0.0, 0.012, 0.0), FVector::YAxisVector, 0.014, 0.003, 0.0008, Matte);
			}

			// The plugs of the two leads, in and out, on the end toward the stage.
			for (const double X : {-0.09, -0.05, 0.05, 0.09})
			{
				const double Radius = FMath::Abs(X) > 0.07 ? 0.013 : 0.0095;
				Model.Drum(FVector(X, -0.03, -HeadDepth / 2.0 - 0.012), FVector::ZAxisVector, Radius, 0.03, 0.002, Trim);
			}

			return Model;
		}

		/**
		 * The bracket: a bar bent down on both sides of the head, a hand wheel on each pivot.
		 */
		void AddBracket(FPlanModel& Model)
		{
			Model.Block(FVector(0.0, Crossbar, 0.0), FVector(2.0 * ArmOffset + 0.006, 0.006, 0.05), 0.0015, Coat);

			for (const double Hand : {-1.0, 1.0})
			{
				const double X = Hand * ArmOffset;
				Model.Block(FVector(X, Crossbar / 2.0 - 0.012, 0.0), FVector(0.006, Crossbar + 0.024, 0.05), 0.0015, Coat);
				Model.Drum(FVector(X - Hand * 0.008, 0.0, 0.0), FVector::XAxisVector, 0.022, 0.012, 0.001, Trim);
				Model.Drum(FVector(X + Hand * 0.016, 0.0, 0.0), FVector::XAxisVector, 0.024, 0.026, 0.005, Matte);
				Model.Drum(FVector(X + Hand * 0.031, 0.0, 0.0), FVector::XAxisVector, 0.008, 0.005, 0.001, Trim);
			}
		}

		/**
		 * The two clamps between the crossbar and the beam: a jaw hooked over each edge of the lower flange, the block
		 * between them and the bolt through the crossbar.
		 */
		void AddClamps(FPlanModel& Model)
		{
			for (const double Hand : {-1.0, 1.0})
			{
				const double X = Hand * BeamEdge;
				Model.Block(FVector(X + Hand * 0.008, BeamUnderside - 0.012, 0.0), FVector(0.016, 0.084, 0.045), 0.003, Coat);
				Model.Block(FVector(X - Hand * 0.014, BeamUnderside + 0.026, 0.0), FVector(0.06, 0.012, 0.045), 0.003, Coat);
				Model.Block(FVector(X - Hand * 0.02, BeamUnderside - 0.046, 0.0), FVector(0.072, 0.018, 0.045), 0.003, Coat);
				Model.Rod(FVector(X - Hand * 0.02, Crossbar - 0.014, 0.0), FVector(X - Hand * 0.02, BeamUnderside - 0.05, 0.0), 0.006, Trim);
				Model.Drum(FVector(X - Hand * 0.02, Crossbar - 0.008, 0.0), FVector::YAxisVector, 0.0095, 0.01, 0.001, Trim);
				Model.Drum(FVector(X - Hand * 0.02, Crossbar + 0.007, 0.0), FVector::YAxisVector, 0.0095, 0.008, 0.001, Trim);
				// The wing bolt that closes the jaw.
				Model.Rod(FVector(X + Hand * 0.016, BeamUnderside - 0.03, 0.0), FVector(X + Hand * 0.05, BeamUnderside - 0.03, 0.0), 0.005, Trim);
				Model.Block(FVector(X + Hand * 0.053, BeamUnderside - 0.03, 0.0), FVector(0.006, 0.012, 0.038), 0.0015, Trim);
			}
		}

		/**
		 * The safety wire from the bracket round the whole beam and back.
		 */
		void AddSafety(FPlanModel& Model)
		{
			const double Out = BeamEdge + 0.012;
			const double Over = BeamUnderside + HallLayout::RiggingBeamSize + 0.006;
			const FVector Wire[] = {FVector(0.06, Crossbar + 0.004, 0.045), FVector(Out, BeamUnderside - 0.02, 0.06), FVector(Out, Over - 0.02, 0.062), FVector(Out - 0.03, Over, 0.062), FVector(0.03 - Out, Over, 0.058), FVector(-Out, Over - 0.02, 0.058),
				FVector(-Out, BeamUnderside - 0.02, 0.06), FVector(-0.06, Crossbar + 0.004, 0.045), FVector(0.0, Crossbar - 0.03, 0.04), FVector(0.06, Crossbar + 0.004, 0.045)};
			Model.Cable(Wire, 0.002, Trim);
			Model.Ring(FVector(0.0, Crossbar - 0.026, 0.036), FVector::ZAxisVector, 0.011, 0.0025, Trim);
		}

		/**
		 * The two leads from the head up to the beam and along under its flange's edge to the next strobe toward the
		 * stage, with the clips that hold them. They run inside the grid's clamps and outside its bolts.
		 */
		void AddLeads(FPlanModel& Model)
		{
			const FTransform Turned = Tilted();
			constexpr double Along = BeamEdge - 0.02;
			constexpr double Hung = BeamUnderside - 0.008;

			for (const bool bIsPower : {true, false})
			{
				const double Radius = bIsPower ? 0.0055 : 0.0035;
				const double X = bIsPower ? Along : Along - 0.0105;
				const double Plug = bIsPower ? 0.09 : 0.05;
				const FVector Up[] = {Turned.TransformPosition(FVector(Plug, -0.03, -HeadDepth / 2.0 - 0.026)), Turned.TransformPosition(FVector(Plug, -0.03, -HeadDepth / 2.0 - 0.07)), FVector(X + 0.01, 0.17, -0.2), FVector(X, BeamUnderside - 0.05, -0.16),
					FVector(X, Hung, -0.24), FVector(X, Hung, -0.4)};
				Model.Cable(Up, Radius, Matte);

				// The lead out of the head joins them from its other plug.
				const FVector Back[] = {Turned.TransformPosition(FVector(-Plug, -0.03, -HeadDepth / 2.0 - 0.026)), Turned.TransformPosition(FVector(-Plug, -0.03, -HeadDepth / 2.0 - 0.06)), FVector(-0.02, 0.2, -0.22),
					FVector(X - 0.02, BeamUnderside - 0.06, -0.14), FVector(X, Hung, -0.05), FVector(X, Hung, 0.08)};
				Model.Cable(Back, Radius, Matte);
				Model.Rod(FVector(X, Hung, -0.39), FVector(X, Hung, 0.081 - RowSpacing / 2.0), Radius, Matte);
				Model.Rod(FVector(X, Hung, 0.079 - RowSpacing / 2.0), FVector(X, Hung, 0.081 - RowSpacing), Radius, Matte);
			}

			constexpr int32 Clips = 6;

			for (int32 Clip = 0; Clip < Clips; ++Clip)
			{
				const double Z = -0.5 - Clip * 1.42;
				Model.Block(FVector(Along - 0.003, Hung - 0.0085, Z), FVector(0.044, 0.003, 0.024), 0.0008, Trim);
				Model.Block(FVector(BeamEdge + 0.002, BeamUnderside + 0.004, Z), FVector(0.003, 0.042, 0.024), 0.0008, Trim);
				Model.Block(FVector(BeamEdge - 0.006, BeamUnderside + 0.0215, Z), FVector(0.018, 0.003, 0.024), 0.0008, Trim);
			}
		}
	}

	FPlanModel Body()
	{
		FPlanModel Model = FPlanModel::ForProp();
		Model.Append(Head(), Tilted());
		AddBracket(Model);
		AddClamps(Model);
		AddSafety(Model);
		AddLeads(Model);

		return Model;
	}

	FPlanModel Face()
	{
		FPlanModel Model = FPlanModel::ForProp();
		const FMatrix Looking = FRotationMatrix::MakeFromZX(Beam(), FVector::XAxisVector);
		Model.Plane(FVector2D(FaceWidth, FaceDepth), FTransform(Looking.ToQuat(), FaceReach * Beam()), 0);

		return Model;
	}
}
