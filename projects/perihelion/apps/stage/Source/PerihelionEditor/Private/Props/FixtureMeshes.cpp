#include "Props/FixtureMeshes.h"

#include "FixturePersonality.h"
#include "PropsLayout.h"
#include "RigLights.h"

namespace Perihelion::FixtureMeshes
{
	namespace
	{
		/**
		 * The material id of the coated housings.
		 */
		constexpr int32 Body = FinishMaterialId(EFinish::CoatedBody);

		/**
		 * The material id of the machined metal parts: bearings, hubs and screws.
		 */
		constexpr int32 Trim = FinishMaterialId(EFinish::MachinedTrim);

		/**
		 * The material id of the matte parts: vents, fins, ribs and the lens's baffle.
		 */
		constexpr int32 Matte = FinishMaterialId(EFinish::Matte);

		/**
		 * How far the front lens's glass reaches under the ring that holds it, metres.
		 */
		constexpr double LensSeat = 0.003;

		/**
		 * How far the glass's dome stands out of that ring, metres.
		 */
		constexpr double LensDome = 0.018;

		/**
		 * How far before the dome the light leaves (`RigLights::LensDistance`), metres.
		 */
		constexpr double LensGap = 0.002;

		/**
		 * The inner edge of the head's lip, where the lens's baffle starts: its radius and its depth along the axis,
		 * metres.
		 */
		const FVector2D LensLip(0.139, 0.29);

		/**
		 * Adds a head's front lens, set back in its barrel: a shallow dome of glass, the ring that holds it by its
		 * edge, and the baffle from the head's lip back to it, four matte black steps that keep stray light off it.
		 */
		void AddFrontLens(FPlanModel& Model)
		{
			constexpr int32 Treads = 4;
			const double Glass = Personalities::Profile.LensRadius() + LensSeat;
			const double Seat = RigLights::LensDistance - LensGap - LensDome;
			TArray<FVector2D> Baffle = {LensLip};

			for (int32 Tread = 1; Tread <= Treads; ++Tread)
			{
				const double Along = static_cast<double>(Tread) / Treads;
				const double Depth = FMath::Lerp(LensLip.Y, Seat, Along);
				Baffle.Add(FVector2D(Baffle.Last().X, Depth));
				Baffle.Add(FVector2D(FMath::Lerp(LensLip.X, Glass, Along), Depth));
			}

			TArray<FVector2D> Dome;

			for (int32 Step = 0; Step <= 24; ++Step)
			{
				const double Angle = UE_DOUBLE_HALF_PI * Step / 24.0;
				Dome.Add(FVector2D(Glass * FMath::Cos(Angle), LensDome * FMath::Sin(Angle)));
			}

			Model.Turned(FVector::ZeroVector, FVector::ZAxisVector, Baffle, Matte);
			Model.Ring(FVector(0.0, 0.0, Seat), FVector::ZAxisVector, Glass, LensSeat, Matte);
			Model.Turned(FVector(0.0, 0.0, Seat), FVector::ZAxisVector, Dome, FinishMaterialId(EFinish::LensGlass));
		}

		/**
		 * A disc of the motor cover on a yoke arm.
		 */
		struct FCoverDisc
		{
			/**
			 * Its radius, metres.
			 */
			double Radius = 0.0;

			/**
			 * How far out from the pan axis along the tilt axis it sits, metres.
			 */
			double Offset = 0.0;

			/**
			 * What it is finished in.
			 */
			EFinish Finish = EFinish::Matte;
		};

		/**
		 * A ring around the head's barrel, there to accent its outline.
		 */
		struct FAccentRing
		{
			/**
			 * Where it sits along the head's axis, metres in front of the tilt axis.
			 */
			double Depth = 0.0;

			/**
			 * Its radius, metres.
			 */
			double Radius = 0.0;

			/**
			 * The radius of its tube, metres.
			 */
			double TubeRadius = 0.0;

			/**
			 * What it is finished in.
			 */
			EFinish Finish = EFinish::Matte;
		};

		/**
		 * A thin annular fin around the head's axis at a depth, from inside the barrel out to a radius, its rim
		 * rounded.
		 */
		void AddFin(FPlanModel& Model, const double Z, const double OuterRadius, const double Thickness, const int32 Material)
		{
			const double Half = 0.5 * Thickness;
			const TArray<FVector2D> Profile = {FVector2D(0.15, -Half), FVector2D(OuterRadius - Half, -Half), FVector2D(OuterRadius - 0.3 * Half, -0.7 * Half), FVector2D(OuterRadius, 0.0), FVector2D(OuterRadius - 0.3 * Half, 0.7 * Half),
				FVector2D(OuterRadius - Half, Half), FVector2D(0.15, Half)};
			Model.Turned(FVector(0.0, 0.0, Z), FVector::ZAxisVector, Profile, Material);
		}
	}

	FPlanModel Base()
	{
		FPlanModel Model = FPlanModel::ForProp();
		Model.Block(FVector(0.0, -0.448, 0.0), FVector(0.68, 0.146, 0.414), 0.03, Body);
		Model.Block(FVector(0.0, -0.38, 0.0), FVector(0.632, 0.039, 0.389), 0.012, Matte);

		// The pan bearing: four turned rings stepping in toward the yoke's bridge.
		Model.Drum(FVector(0.0, -0.36, 0.0), FVector::YAxisVector, 0.185, 0.016, 0.003, Trim);
		Model.Drum(FVector(0.0, -0.349, 0.0), FVector::YAxisVector, 0.174, 0.016, 0.003, Matte);
		Model.Drum(FVector(0.0, -0.332, 0.0), FVector::YAxisVector, 0.184, 0.016, 0.004, Body);
		Model.Drum(FVector(0.0, -0.317, 0.0), FVector::YAxisVector, 0.169, 0.016, 0.003, Trim);

		for (const double Side : {-1.0, 1.0})
		{
			Model.Block(FVector(0.248 * Side, -0.534, 0.0), FVector(0.122, 0.043, 0.301), 0.015, Matte);

			// The control panel on each long face: a recessed plate, a display and four buttons, the last one lit.
			Model.Block(FVector(0.0, -0.43, 0.208 * Side), FVector(0.203, 0.071, 0.008), 0.003, Matte);
			Model.Block(FVector(-0.032 * Side, -0.429, 0.214 * Side), FVector(0.094, 0.035, 0.005), 0.002, FinishMaterialId(EFinish::MeterBars));

			for (int32 Button = 0; Button < 4; ++Button)
			{
				Model.Drum(FVector((0.034 + 0.015 * Button) * Side, -0.431, 0.216 * Side), FVector::ZAxisVector, 0.005, 0.006, 0.0015, Button == 3 ? FinishMaterialId(EFinish::LitControlGreen) : Trim);
			}

			// The vents either side of the panel.
			for (int32 Slat = 0; Slat < 11; ++Slat)
			{
				for (const double Face : {-1.0, 1.0})
				{
					Model.Block(FVector((0.122 + 0.017 * Slat) * Side, -0.432, 0.207 * Face), FVector(0.01, 0.054, 0.006), 0.0019, Matte);
				}
			}

			for (const double Face : {-1.0, 1.0})
			{
				Model.Drum(FVector(0.301 * Side, -0.49, 0.209 * Face), FVector::ZAxisVector, 0.006, 0.006, 0.0015, Trim);
			}

			// The end plate with its carry handle and the three connectors under it.
			Model.Block(FVector(0.341 * Side, -0.447, 0.0), FVector(0.008, 0.08, 0.28), 0.003, Matte);
			Model.Cable({FVector(0.343 * Side, -0.41, -0.125), FVector(0.366 * Side, -0.408, -0.112), FVector(0.377 * Side, -0.405, -0.06), FVector(0.378 * Side, -0.404, 0.0), FVector(0.377 * Side, -0.405, 0.06), FVector(0.366 * Side, -0.408, 0.112),
							FVector(0.343 * Side, -0.41, 0.125)},
				0.008, Trim);

			for (int32 Connector = -1; Connector <= 1; ++Connector)
			{
				Model.Drum(FVector(0.349 * Side, -0.468, 0.087 * Connector), FVector::XAxisVector, 0.03, 0.014, 0.003, Trim);
				Model.Drum(FVector(0.356 * Side, -0.468, 0.087 * Connector), FVector::XAxisVector, 0.023, 0.006, 0.0015, Matte);
			}
		}

		return Model;
	}

	FPlanModel Yoke()
	{
		FPlanModel Model = FPlanModel::ForProp();
		Model.Block(FVector(0.0, -0.296, 0.0), FVector(0.553, 0.081, 0.235), 0.035, Body);
		for (const double Side : {-1.0, 1.0})
		{
			// The arm: a round boss around the tilt axis on a leg down to the bridge, cast as one, every edge rounded.
			Model.Drum(FVector(0.255 * Side, 0.0, 0.0), FVector::XAxisVector, 0.112, 0.096, 0.016, Body);
			Model.Block(FVector(0.255 * Side, -0.16, -0.008), FVector(0.096, 0.3, 0.222), 0.016, Body);

			// The tilt hub inside the arm and the motor cover outside it: discs stepping in, a ring and six bolts.
			Model.Drum(FVector(0.195 * Side, 0.0, 0.0), FVector::XAxisVector, 0.054, 0.07, 0.004, Trim);
			const FCoverDisc Covers[] = {{0.098, 0.305, EFinish::Matte}, {0.092, 0.31, EFinish::CoatedBody}, {0.075, 0.317, EFinish::MachinedTrim}, {0.069, 0.321, EFinish::Matte}, {0.058, 0.324, EFinish::CoatedBody}};

			for (const FCoverDisc& Cover : Covers)
			{
				Model.Drum(FVector(Cover.Offset * Side, 0.0, 0.0), FVector::XAxisVector, Cover.Radius, 0.012, 0.003, FinishMaterialId(Cover.Finish));
			}

			Model.Ring(FVector(0.33 * Side, 0.0, 0.0), FVector::XAxisVector, 0.046, 0.0019, Trim);

			for (int32 Bolt = 0; Bolt < 6; ++Bolt)
			{
				const double Angle = UE_DOUBLE_PI * Bolt / 3.0;
				Model.Drum(FVector(0.318 * Side, 0.083 * FMath::Cos(Angle), 0.083 * FMath::Sin(Angle)), FVector::XAxisVector, 0.005, 0.006, 0.0015, Trim);
			}

			// The grip ribs on the arm's outer face and the gussets at its foot.
			for (int32 Rib = 0; Rib < 8; ++Rib)
			{
				Model.Block(FVector(0.304 * Side, -0.128 - 0.014 * Rib, 0.0), FVector(0.006, 0.007, 0.124), 0.0018, Matte);
			}

			for (const double Face : {-1.0, 1.0})
			{
				Model.Block(FVector(0.253 * Side, -0.19, 0.119 * Face), FVector(0.03, 0.127, 0.006), 0.002, Matte);
			}
		}

		return Model;
	}

	FPlanModel Head()
	{
		FPlanModel Model = FPlanModel::ForProp();

		// The barrel's outline from the fan at the back to the lip around the lens, (radius, depth along the axis).
		const FVector2D Outline[] = {{0.075, -0.28}, {0.127, -0.276}, {0.162, -0.253}, {0.178, -0.214}, {0.186, -0.154}, {0.19, -0.054}, {0.192, -0.01}, {0.184, 0.04}, {0.159, 0.088}, {0.16, 0.155}, {0.166, 0.212}, {0.181, 0.239}, {0.182, 0.271},
			{0.176, 0.291}, {0.164, 0.3}, {0.142, 0.3}, {0.139, 0.29}};
		Model.Turned(FVector::ZeroVector, FVector::ZAxisVector, Model.SmoothProfile(Outline), Body);

		// The cooling fins around the rear of the barrel.
		for (int32 Fin = 0; Fin < 12; ++Fin)
		{
			AddFin(Model, -0.214 + 0.0125 * Fin, 0.193 + 0.012 * FMath::Sin((Fin + 1) * 0.142), 0.0045, Matte);
		}

		// The ribs around the waist in front of the trunnions.
		for (int32 Rib = 0; Rib < 32; ++Rib)
		{
			const double Angle = UE_DOUBLE_TWO_PI * Rib / 32.0;
			Model.Block(FVector(-0.161 * FMath::Sin(Angle), 0.161 * FMath::Cos(Angle), 0.146), FVector(0.016, 0.006, 0.107), 0.0025, Matte, FQuat(FVector::ZAxisVector, Angle));
		}

		const FAccentRing Rings[] = {{-0.227, 0.175, 0.004, EFinish::CoatedBody}, {-0.061, 0.193, 0.003, EFinish::MachinedTrim}, {0.056, 0.174, 0.003, EFinish::Matte}, {0.09, 0.161, 0.006, EFinish::CoatedBody}, {0.208, 0.166, 0.005, EFinish::CoatedBody},
			{0.249, 0.182, 0.003, EFinish::MachinedTrim}, {0.277, 0.18, 0.004, EFinish::Matte}, {0.298, 0.162, 0.003, EFinish::MachinedTrim}, {0.296, 0.142, 0.004, EFinish::Matte}};

		for (const FAccentRing& Ring : Rings)
		{
			Model.Ring(FVector(0.0, 0.0, Ring.Depth), FVector::ZAxisVector, Ring.Radius, Ring.TubeRadius, FinishMaterialId(Ring.Finish));
		}

		for (int32 Bolt = 0; Bolt < 8; ++Bolt)
		{
			const double Angle = UE_DOUBLE_PI * Bolt / 4.0;
			Model.Drum(FVector(0.154 * FMath::Cos(Angle), 0.154 * FMath::Sin(Angle), 0.301), FVector::ZAxisVector, 0.006, 0.005, 0.0015, Trim);
		}

		AddFrontLens(Model);

		// The fan grille at the back: a perforated disc, six rings, four spokes and the hub.
		Model.Drum(FVector(0.0, 0.0, -0.28), FVector::ZAxisVector, 0.116, 0.012, 0.003, FinishMaterialId(EFinish::FineGrille));

		for (int32 Ring = 1; Ring <= 6; ++Ring)
		{
			Model.Ring(FVector(0.0, 0.0, -0.287), FVector::ZAxisVector, 0.017 * Ring, 0.0026, Matte);
		}

		for (int32 Spoke = 0; Spoke < 4; ++Spoke)
		{
			const double Angle = UE_DOUBLE_HALF_PI * Spoke;
			Model.Rod(FVector(0.0, 0.0, -0.29), FVector(0.111 * FMath::Sin(Angle), 0.111 * FMath::Cos(Angle), -0.29), 0.003, Matte);
		}

		Model.Drum(FVector(0.0, 0.0, -0.291), FVector::ZAxisVector, 0.026, 0.008, 0.002, Matte);

		// The trunnions the yoke's tilt hubs hold.
		for (const double Side : {-1.0, 1.0})
		{
			Model.Drum(FVector(0.2 * Side, 0.0, 0.0), FVector::XAxisVector, 0.045, 0.03, 0.003, Trim);
		}

		return Model;
	}

	FPlanModel Clamp()
	{
		FPlanModel Model = FPlanModel::ForProp();

		for (const double Side : {-1.0, 1.0})
		{
			// The bar bolted to the skids, a half coupler round each bottom chord and the braces to the bar's middle.
			Model.Rod(FVector(0.22 * Side, -0.532, -0.29), FVector(0.22 * Side, -0.532, 0.29), 0.021, Trim);

			for (const double Chord : {-1.0, 1.0})
			{
				const FVector Jaw(0.22 * Side, -0.573, 0.28 * Chord);
				Model.Ring(Jaw, FVector::XAxisVector, 0.045, 0.012, Trim);
				Model.Rod(FVector(0.22 * Side, -0.516, 0.0), FVector(0.22 * Side, -0.576, 0.265 * Chord), 0.014, Body);

				// The coupler's bolt down through the bar, its hex head on top, and the wing bolt that closes the jaw
				// on the chord's outer side.
				Model.Rod(Jaw + FVector(0.0, 0.03, 0.0), Jaw + FVector(0.0, 0.07, 0.0), 0.006, Trim);
				Model.Drum(Jaw + FVector(0.0, 0.0675, 0.0), FVector::YAxisVector, 0.012, 0.008, 0.0015, Trim);
				Model.Rod(Jaw + FVector(0.0, -0.035, Chord * 0.03), Jaw + FVector(0.0, -0.035, Chord * 0.085), 0.006, Trim);
				Model.Block(Jaw + FVector(0.0, -0.035, Chord * 0.088), FVector(0.004, 0.012, 0.034), 0.0015, Trim, FPlanModel::Turn(FVector::ZAxisVector, 90.0));
			}
		}

		// The safety wire, looped from the base round a chord and closed by its carabiner.
		Model.Cable({FVector(-0.24, -0.43, -0.19), FVector(-0.389, -0.334, -0.32), FVector(-0.497, -0.506, -0.29), FVector(-0.572, -0.609, -0.27), FVector(-0.93, -0.616, -0.287)}, 0.005, Trim);
		Model.Ring(FVector(-0.24, -0.43, -0.19), FVector::XAxisVector, 0.014, 0.0035, Trim);
		return Model;
	}

	FPlanModel BasePad()
	{
		FPlanModel Model = FPlanModel::ForProp();
		Model.Block(FVector::ZeroVector, FVector(0.675, PropsLayout::BasePadThickness, 0.398), 0.004, Matte);
		return Model;
	}
}
