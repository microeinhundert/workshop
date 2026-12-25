#include "Props/BoothMeshes.h"

#include "DynamicMesh/DynamicMesh3.h"
#include "DynamicMesh/DynamicMeshAttributeSet.h"
#include "DynamicMesh/MeshNormals.h"
#include "Math/RandomStream.h"

#include "PropsLayout.h"
#include "StageSpace.h"
#include "VenueLayout.h"

namespace Perihelion::BoothMeshes
{
	namespace
	{
		/**
		 * The material id of the coated housings.
		 */
		constexpr int32 Body = FinishMaterialId(EFinish::CoatedBody);

		/**
		 * The material id of the machined metal parts: caps, brackets and screws.
		 */
		constexpr int32 Trim = FinishMaterialId(EFinish::MachinedTrim);

		/**
		 * The material id of the matte parts: recesses, feet and leads.
		 */
		constexpr int32 Matte = FinishMaterialId(EFinish::Matte);

		/**
		 * The material id of the platters and the monitors' edges, in brushed aluminium.
		 */
		constexpr int32 Aluminium = FinishMaterialId(EFinish::BrushedAluminium);

		/**
		 * The material id of the parts in dark composite, such as the monitors' side plates.
		 */
		constexpr int32 Composite = FinishMaterialId(EFinish::DarkComposite);

		using VenueLayout::BoothDeskTop;

		/**
		 * The console between the players, around its foot: five channels of knobs, faders and meters, a crossfader and
		 * the leads to the players.
		 */
		FPlanModel Console()
		{
			FPlanModel Model = FPlanModel::ForProp();
			Model.Block(FVector::ZeroVector, FVector(0.461, 0.139, 0.81), 0.027, Body);

			for (int32 Channel = -2; Channel <= 2; ++Channel)
			{
				const double X = 0.085 * Channel;

				for (int32 Knob = 0; Knob < 6; ++Knob)
				{
					const double Z = 0.302 - 0.071 * Knob;
					Model.Drum(FVector(X, 0.087, Z), FVector::YAxisVector, 0.024, 0.033, 0.004, Matte);
					Model.Drum(FVector(X, 0.106, Z), FVector::YAxisVector, 0.021, 0.014, 0.004, Trim);
					Model.Block(FVector(X, 0.114, Z - 0.012), FVector(0.004, 0.003, 0.014), 0.0, Knob == 0 ? FinishMaterialId(EFinish::LitControlAmber) : FinishMaterialId(EFinish::StageTintedMarker));
				}

				Model.Block(FVector(X, 0.071, -0.208), FVector(0.009, 0.006, 0.173), 0.0, Matte);
				Model.Block(FVector(X, 0.093, -0.206 + 0.051 * FMath::Cos(static_cast<double>(Channel))), FVector(0.059, 0.028, 0.032), 0.006, Body);

				for (int32 Segment = 0; Segment < 9; ++Segment)
				{
					int32 Lit = Matte;

					if (Segment < 5)
					{
						Lit = FinishMaterialId(EFinish::LitControlGreen);
					}
					else if (Segment < 7)
					{
						Lit = FinishMaterialId(EFinish::LitControlAmber);
					}

					Model.Block(FVector(X + 0.032, 0.071, 0.047 + 0.018 * Segment), FVector(0.007, 0.004, 0.011), 0.0, Lit);
				}
			}

			Model.Block(FVector(0.0, 0.071, -0.34), FVector(0.235, 0.004, 0.011), 0.0, Matte);
			Model.Block(FVector(0.024, 0.091, -0.34), FVector(0.035, 0.026, 0.057), 0.005, Trim);

			for (int32 Lead = -2; Lead <= 2; ++Lead)
			{
				const double X = 0.545 * Lead;
				Model.Cable({FVector(X, 0.0, 0.377), FVector(X + 0.04, 0.029, 0.51), FVector(0.77 * X, -0.018, 0.633), FVector(0.77 * X, -0.082, 0.718)}, 0.009, Matte);
			}

			return Model;
		}

		/**
		 * A monitor stack's steel saddle, in the stack's frame: a plinth, a cradle, two side cheeks with the rack's
		 * tilt pivots and raked struts.
		 */
		FPlanModel Saddle()
		{
			FPlanModel Model = FPlanModel::ForProp();
			Model.Block(FVector(0.0, 0.066, 0.02), FVector(1.17, 0.132, 0.92), 0.026, Matte);
			Model.Block(FVector(0.0, 0.21, 0.03), FVector(1.075, 0.206, 0.71), 0.023, Body);

			for (const double Side : {-1.0, 1.0})
			{
				Model.Block(FVector(Side * 0.49, 0.455, 0.018), FVector(0.072, 0.47, 0.352), 0.018, Trim);
				Model.Drum(FVector(Side * 0.524, 0.618, 0.032), FVector::XAxisVector, 0.069, 0.061, 0.006, Body);
				Model.Rod(FVector(Side * 0.478, 0.2, 0.3), FVector(Side * 0.478, 0.67, 0.055), 0.035, Trim);
			}

			return Model;
		}

		/**
		 * The straps that couple a stack's three cabinets, in the rack's frame.
		 */
		FPlanModel Straps()
		{
			FPlanModel Model = FPlanModel::ForProp();

			for (const double Side : {-1.0, 1.0})
			{
				Model.Block(FVector(Side * 0.51, 0.51, 0.185), FVector(0.049, 1.035, 0.076), 0.008, Body);
				Model.Block(FVector(Side * 0.544, 0.508, -0.184), FVector(0.02, 1.019, 0.043), 0.005, Trim);

				for (int32 Cabinet = 0; Cabinet < 3; ++Cabinet)
				{
					Model.Drum(FVector(0.557 * Side, 0.165 + 0.339 * Cabinet, -0.184), FVector::XAxisVector, 0.019, 0.019, 0.003, Trim);
				}
			}

			return Model;
		}

		/**
		 * The operator's accessories on the desk: patch leads, two side units with keys, the handheld mic on its rest
		 * and a bottle on a coaster.
		 */
		void AddAccessories(FPlanModel& Model)
		{
			for (const double Side : {-1.0, 1.0})
			{
				for (int32 Lead = 0; Lead < 3; ++Lead)
				{
					const double X = 0.46 + 0.19 * Lead;
					Model.Cable({FVector(Side * X, BoothDeskTop + 0.056, -2.23), FVector(Side * (X + 0.04), BoothDeskTop + 0.066, -2.144), FVector(Side * (1.16 + 0.05 * Lead), BoothDeskTop + 0.026, -2.03 + 0.058 * Lead),
									FVector(Side * (1.36 + 0.05 * Lead), BoothDeskTop + 0.023, -2.27), FVector(Side * 1.284, BoothDeskTop + 0.023, -2.44), FVector(Side * 1.168, BoothDeskTop + 0.056, -2.406)},
						0.008, Lead == 1 ? Body : Matte);
				}

				Model.Block(FVector(Side * 1.64, BoothDeskTop + 0.035, -2.452), FVector(0.392, 0.053, 0.85), 0.022, Matte);

				for (int32 Key = 0; Key < 5; ++Key)
				{
					Model.Block(FVector(Side * (1.51 + 0.063 * Key), BoothDeskTop + 0.066, -2.16), FVector(0.042, 0.016, 0.055), 0.006, Body);
				}
			}

			// The handheld mic: a tapered handle, a collar and a ball grille, on a rubber rest.
			const FVector Mic(1.353, BoothDeskTop + 0.083, -2.855);
			Model.Block(FVector(1.353, BoothDeskTop + 0.027, -2.7), FVector(0.172, 0.04, 0.289), 0.016, Matte);
			Model.Turned(Mic, FVector::ZAxisVector, {FVector2D(0.0, 0.0), FVector2D(0.024, 0.0), FVector2D(0.032, 0.244), FVector2D(0.0, 0.244)}, Body);
			Model.Drum(Mic + FVector(0.0, 0.0, 0.217), FVector::ZAxisVector, 0.033, 0.016, 0.003, Trim);
			TArray<FVector2D> Ball;

			for (int32 Step = 0; Step <= 32; ++Step)
			{
				const double Angle = UE_PI * static_cast<float>(Step) / 32.0 - UE_HALF_PI;
				Ball.Add(FVector2D(0.052 * FMath::Cos(Angle), 0.052 * FMath::Sin(Angle)));
			}

			Model.Turned(Mic + FVector(0.0, 0.001, 0.269), FVector::ZAxisVector, Ball, FinishMaterialId(EFinish::PerforatedGrille));
			Model.Ring(Mic + FVector(0.0, 0.001, 0.268), FVector::ZAxisVector, 0.051, 0.003, Trim);

			Model.Drum(FVector(-1.35, BoothDeskTop + 0.012, -2.692), FVector::YAxisVector, 0.085, 0.01, 0.003, Matte);
			Model.Drum(FVector(-1.35, BoothDeskTop + 0.085, -2.692), FVector::YAxisVector, 0.049, 0.142, 0.006, Composite);
			Model.Drum(FVector(-1.35, BoothDeskTop + 0.159, -2.692), FVector::YAxisVector, 0.05, 0.008, 0.002, Trim);
			Model.Drum(FVector(-1.35, BoothDeskTop + 0.163, -2.692), FVector::YAxisVector, 0.045, 0.003, 0.001, Matte);
		}

		/**
		 * Sets the material id of the triangles of a mesh whose normal points up to `Worktop`.
		 */
		void ShadeTops(FPlanModel& Model)
		{
			Model.Reshape([](UE::Geometry::FDynamicMesh3& Editable) {
				UE::Geometry::FDynamicMeshMaterialAttribute* const MaterialIds = Editable.Attributes()->GetMaterialID();

				for (const int32 Triangle : Editable.TriangleIndicesItr())
				{
					if (Editable.GetTriNormal(Triangle).Y > 0.99)
					{
						MaterialIds->SetValue(Triangle, static_cast<int32>(EBoothBlockSurface::Worktop));
					}
				}
			});
		}
	}

	FPlanModel Player()
	{
		FPlanModel Model = FPlanModel::ForProp();
		Model.Block(FVector::ZeroVector, FVector(0.565, 0.103, 0.768), 0.035, Body);
		Model.Block(FVector(0.0, 0.053, 0.0), FVector(0.551, 0.028, 0.752), 0.012, Matte);

		// The platter: a body, two brushed jog surfaces, a centre cap, rings and the strobe dots around its rim.
		const FVector Platter(0.0, 0.0, -0.035);
		Model.Drum(Platter + FVector(0.0, 0.08, 0.0), FVector::YAxisVector, 0.188, 0.041, 0.006, Body);
		Model.Drum(Platter + FVector(0.0, 0.103, 0.0), FVector::YAxisVector, 0.177, 0.019, 0.004, Aluminium);
		Model.Drum(Platter + FVector(0.0, 0.115, 0.0), FVector::YAxisVector, 0.165, 0.014, 0.003, Aluminium);
		Model.Drum(Platter + FVector(0.0, 0.124, 0.0), FVector::YAxisVector, 0.071, 0.008, 0.002, Body);

		for (const auto& [Radius, Material] : {TPair<double, int32>(0.178, Trim), TPair<double, int32>(0.151, Trim), TPair<double, int32>(0.069, FinishMaterialId(EFinish::StageTintedMarker)), TPair<double, int32>(0.052, Trim)})
		{
			Model.Ring(Platter + FVector(0.0, 0.127, 0.0), FVector::YAxisVector, Radius, 0.0025, Material);
		}

		for (int32 Dot = 0; Dot < 40; ++Dot)
		{
			const double Angle = UE_TWO_PI * static_cast<float>(Dot) / 40.0;
			Model.Drum(Platter + FVector(0.171 * FMath::Cos(Angle), 0.115, 0.171 * FMath::Sin(Angle)), FVector::YAxisVector, 0.004, 0.006, 0.0, Matte);
		}

		// The performance pads, each with a lit strip in the cue colours.
		const int32 PadColours[] = {FinishMaterialId(EFinish::LitControlCyan), FinishMaterialId(EFinish::LitControlAmber), FinishMaterialId(EFinish::LitControlCyan), FinishMaterialId(EFinish::LitControlGreen)};

		for (int32 Pad = 0; Pad < 8; ++Pad)
		{
			const double X = (Pad - 3.5) * 0.045;
			Model.Block(FVector(X, 0.073, -0.31), FVector(0.04, 0.019, 0.057), 0.006, Body);
			Model.Block(FVector(X, 0.084, -0.326), FVector(0.024, 0.004, 0.009), 0.0, PadColours[Pad % 4]);
		}

		// The play and cue buttons, lit rings round machined caps.
		for (const auto& [Z, Material] : {TPair<double, int32>(-0.307, FinishMaterialId(EFinish::LitControlGreen)), TPair<double, int32>(-0.207, FinishMaterialId(EFinish::LitControlAmber))})
		{
			Model.Drum(FVector(0.224, 0.082, Z), FVector::YAxisVector, 0.037, 0.018, 0.004, Trim);
			Model.Drum(FVector(0.224, 0.092, Z), FVector::YAxisVector, 0.033, 0.011, 0.003, Matte);
			Model.Ring(FVector(0.224, 0.098, Z), FVector::YAxisVector, 0.031, 0.003, Material);
		}

		Model.Block(FVector(-0.227, 0.07, -0.04), FVector(0.012, 0.008, 0.31), 0.0, Trim);
		Model.Block(FVector(-0.227, 0.091, -0.04), FVector(0.064, 0.029, 0.037), 0.008, Body);

		for (int32 Button = 0; Button < 7; ++Button)
		{
			Model.Block(FVector(0.228, 0.077, -0.12 + 0.043 * Button), FVector(0.044, 0.014, 0.024), 0.005, Button == 4 ? FinishMaterialId(EFinish::LitControlCyan) : Body);
		}

		// The screen's housing on two posts, its waveform facing the operator.
		Model.Block(FVector(0.0, 0.129, 0.288), FVector(0.409, 0.221, 0.038), 0.015, Body);
		Model.Plane(FVector2D(0.384, 0.185), FTransform(FPlanModel::Turn(FVector::YAxisVector, 180.0), FVector(0.0, 0.135, 0.268)), FinishMaterialId(EFinish::WaveformScreen));

		for (const double Side : {-1.0, 1.0})
		{
			Model.Drum(FVector(0.234 * Side, 0.093, 0.239), FVector::YAxisVector, 0.023, 0.052, 0.004, Trim);
		}

		return Model;
	}

	FPlanModel PlayerRails()
	{
		FPlanModel Model = FPlanModel::ForProp();
		const int32 Red = FinishMaterialId(EFinish::RedAnodised);

		for (const double Side : {-1.0, 1.0})
		{
			Model.Block(FVector(0.272 * Side, 0.012, 0.0), FVector(0.033, 0.128, 0.767), 0.008, Red);
		}

		Model.Block(FVector(0.0, 0.003, -0.378), FVector(0.56, 0.117, 0.027), 0.009, Red);
		Model.Block(FVector(0.0, 0.025, -0.395), FVector(0.29, 0.05, 0.009), 0.004, Matte);
		return Model;
	}

	FPlanModel MonitorCabinet()
	{
		FPlanModel Model = FPlanModel::ForProp();
		Model.Block(FVector::ZeroVector, FVector(1.06, 0.332, 0.49), 0.032, Matte);

		for (const double Side : {-1.0, 1.0})
		{
			Model.Block(FVector(Side * 0.35, 0.0, -0.249), FVector(0.333, 0.301, 0.02), 0.012, FinishMaterialId(EFinish::FineGrille));
			Model.Block(FVector(Side * 0.526, 0.0, -0.009), FVector(0.025, 0.32, 0.49), 0.009, Composite);
			Model.Block(FVector(Side * 0.538, 0.0, 0.035), FVector(0.01, 0.101, 0.208), 0.005, Body);
			Model.Block(FVector(Side * 0.54, 0.0, 0.03), FVector(0.012, 0.064, 0.151), 0.006, Matte);
			Model.Block(FVector(0.0, Side * 0.162, -0.245), FVector(1.058, 0.014, 0.028), 0.005, Aluminium);
			Model.Block(FVector(Side * 0.517, 0.0, -0.256), FVector(0.014, 0.326, 0.017), 0.004, Aluminium);
			Model.Block(FVector(Side * 0.178, 0.0, -0.257), FVector(0.009, 0.305, 0.017), 0.003, Trim);

			for (const double End : {-1.0, 1.0})
			{
				Model.Drum(FVector(Side * 0.48, End * 0.134, -0.264), FVector::ZAxisVector, 0.008, 0.011, 0.002, Trim);
				Model.Drum(FVector(Side * 0.128, End * 0.126, -0.264), FVector::ZAxisVector, 0.01, 0.01, 0.002, Matte);
				Model.Block(FVector(Side * 0.539, End * 0.136, 0.13), FVector(0.024, 0.072, 0.089), 0.009, Trim);
			}

			// The waveguide's flares, angled out either side of the throat, and its top and bottom lips.
			Model.Block(FVector(Side * 0.111, 0.0, -0.27), FVector(0.129, 0.29, 0.018), 0.006, Composite, FQuat(FVector::YAxisVector, 0.29 * Side));
			Model.Block(FVector(0.0, Side * 0.136, -0.266), FVector(0.326, 0.019, 0.036), 0.006, Composite);
		}

		Model.Block(FVector(0.0, 0.0, -0.248), FVector(0.352, 0.297, 0.009), 0.004, Matte);
		Model.Block(FVector(0.0, 0.0, -0.256), FVector(0.093, 0.233, 0.01), 0.004, Matte);
		Model.Ring(FVector(0.425, 0.087, -0.266), FVector::ZAxisVector, 0.016, 0.004, FinishMaterialId(EFinish::Brass));
		return Model;
	}

	FPlanModel Booth()
	{
		FPlanModel Model = FPlanModel::ForProp();
		Model.Append(Console(), FTransform(PropsLayout::Console()));

		// The edge rail round the desk's front.
		const FVector Rail(0.0, BoothDeskTop + 0.003, -2.85);

		for (const double Z : {-0.164, 1.14})
		{
			Model.Rod(Rail + FVector(-4.48, 0.0, Z), Rail + FVector(4.48, 0.0, Z), 0.024, Body);
		}

		for (const double Side : {-1.0, 1.0})
		{
			Model.Rod(Rail + FVector(Side * 4.48, 0.0, -0.164), Rail + FVector(Side * 4.48, 0.0, 1.14), 0.024, Body);
		}

		const FPlanModel StackSaddle = Saddle();
		const FPlanModel RackStraps = Straps();

		for (const int32 Side : {-1, 1})
		{
			const PropsLayout::FMonitorStack Stack = PropsLayout::MonitorStack(Side);
			const FTransform Frame(FPlanModel::Turn(FVector::YAxisVector, Stack.Yaw), Stack.Position);
			const FTransform Rack(FPlanModel::Turn(FVector::XAxisVector, Stack.RackTilt), Stack.RackPosition);
			Model.Append(StackSaddle, Frame);
			Model.Append(RackStraps, Rack * Frame);

			// The speaker leads from each cabinet's jack down to the saddle's plinth.
			FPlanModel Leads = FPlanModel::ForProp();

			for (int32 Cabinet = 0; Cabinet < 3; ++Cabinet)
			{
				const FVector Jack = Rack.TransformPosition(FVector(0.31 * Side, 0.167 + 0.339 * Cabinet, 0.245));
				Leads.Cable({Jack, Jack + FVector(0.04 * Side, 0.0, 0.087), FVector(0.61 * Side, 0.47, 0.35 - 0.033 * Cabinet), FVector(0.64 * Side, 0.112, 0.31), FVector(0.48 * Side, 0.034, 0.225)}, 0.012, Matte);
			}

			Model.Append(Leads, Frame);
		}

		AddAccessories(Model);
		return Model;
	}

	FPlanModel BoothBlocks()
	{
		FPlanModel Model = FPlanModel::ForProp();

		for (const FBox& Box : {PropsLayout::BoothBox(), PropsLayout::Desk()})
		{
			Model.Block(Box.GetCenter(), Box.GetSize(), 0.0, static_cast<int32>(EBoothBlockSurface::Black));
		}

		ShadeTops(Model);
		return Model;
	}

	FPlanModel Skirt()
	{
		// The drape in its own frame: 3.28 m wide and .948 m deep, gathered on the desk's edge into 24 folds that
		// deepen toward the hem.
		constexpr double Width = 3.28;
		constexpr double Depth = 0.948;
		constexpr int32 Folds = 24;
		FPlanModel Drape = FPlanModel::ForProp();
		Drape.Plane(FVector2D(Width, Depth), FTransform::Identity, 0, 240, 48);
		const FRandomStream Gathering(0x5C1A7);
		TArray<double> FoldPhases;

		for (int32 Fold = 0; Fold <= Folds + 1; ++Fold)
		{
			FoldPhases.Add(Gathering.FRandRange(-0.6, 0.6));
		}

		Drape.Reshape([&FoldPhases](UE::Geometry::FDynamicMesh3& Editable) {
			for (const int32 Vertex : Editable.VertexIndicesItr())
			{
				const FVector3d Point = Editable.GetVertex(Vertex) / StageSpace::CentimetresPerMetre;
				const double Across = (Point.X + 0.5 * Width) / Width * Folds;
				const double Hem = 0.5 - Point.Y / Depth;
				const int32 Fold = FMath::Clamp(FMath::FloorToInt32(Across), 0, Folds);
				const double Phase = FMath::Lerp(FoldPhases[Fold], FoldPhases[Fold + 1], FMath::Frac(Across));
				const double Swing = 0.012 + 0.02 * FMath::Pow(Hem, 0.7);
				const double Sway = 0.008 * FMath::Sin(2.1 * Point.X + 3.0 * Point.Y);
				const double Offset = 0.036 + Swing * FMath::Sin(UE_TWO_PI * Across + Phase) + Sway;
				Editable.SetVertex(Vertex, FVector3d(Point.X, Point.Y, Offset) * StageSpace::CentimetresPerMetre);
			}

			UE::Geometry::FMeshNormals::InitializeOverlayToPerVertexNormals(Editable.Attributes()->PrimaryNormals());
		});

		// The back face, a cloth's thickness behind, so the drape shows from both sides.
		FPlanModel Back = FPlanModel::ForProp();
		Back.Append(Drape, FTransform(FVector(0.0, 0.0, -0.003)));
		Back.Reshape([](UE::Geometry::FDynamicMesh3& Editable) {
			Editable.ReverseOrientation(true);
		});

		FPlanModel Model = FPlanModel::ForProp();
		const FTransform Hang(FPlanModel::Turn(FVector::YAxisVector, 180.0), FVector(0.0, BoothDeskTop - Depth / 2.0, -3.038));
		Model.Append(Drape, Hang);
		Model.Append(Back, Hang);
		return Model;
	}
}
