#include "Props/FrontOfStageMeshes.h"

#include "Math/RandomStream.h"

#include "PropsLayout.h"
#include "Venue/DisplayFrame.h"
#include "VenueLayout.h"

namespace Perihelion::FrontOfStageMeshes
{
	namespace
	{
		/**
		 * The material id of the coated steel and housings.
		 */
		constexpr int32 Body = FinishMaterialId(EFinish::CoatedBody);

		/**
		 * The material id of the machined metal parts: rails, nosings and screws.
		 */
		constexpr int32 Trim = FinishMaterialId(EFinish::MachinedTrim);

		/**
		 * The material id of the matte parts: tape, grooves and the risers' fronts.
		 */
		constexpr int32 Matte = FinishMaterialId(EFinish::Matte);

		using VenueLayout::DeckTop;

		/**
		 * The fascia in front of the booth: the booth's LED panel (`VenueLayout::BoothScreen`) in the display frame
		 * every LED wall stands in, the trim posts either side of it with their brackets and struts back to the shell,
		 * the kick rail along the deck and the two rails of the lip over the desk's front edge, clear of the panel's
		 * top row.
		 */
		void AddFascia(FPlanModel& Model)
		{
			const VenueLayout::FPanel Panel = VenueLayout::BoothScreen();
			const double HalfWidth = Panel.Width / 2.0;
			const double Top = Panel.Centre.Y + Panel.Height / 2.0;
			Model.Append(VenueModels::DisplayFrame(Panel.Width, Panel.Height), FTransform(Panel.Centre));

			for (const double Side : {-1.0, 1.0})
			{
				const double X = (HalfWidth + 0.07) * Side;
				Model.Rod(FVector(X, DeckTop + 0.01, -1.63), FVector(X, Top + 0.091, -1.63), 0.035, Trim);

				for (int32 Bracket = 0; Bracket < 5; ++Bracket)
				{
					Model.Block(FVector(X, DeckTop + 0.1 + 0.43 * Bracket, -1.624), FVector(0.093, 0.092, 0.057), 0.013, Body);
				}

				// The struts run back beside the shell, so a clamp holds each one's end to its side.
				const double ShellX = 0.5 * VenueLayout::BoothBlockSize.X * Side;

				for (int32 Strut = 0; Strut < 4; ++Strut)
				{
					const double Y = DeckTop + 0.09 + 0.48 * Strut;
					Model.Rod(FVector(X, Y, -2.98), FVector(X, Y, -1.65), 0.021, Body);
					Model.Block(FVector(0.5 * (ShellX + X) + 0.0125 * Side, Y, -2.955), FVector(FMath::Abs(X - ShellX) + 0.045, 0.062, 0.062), 0.008, Body);
				}
			}

			for (const double Y : {DeckTop + 0.02, Top + 0.04, Top + 0.093})
			{
				Model.Rod(FVector(-HalfWidth - 0.1, Y, -1.631), FVector(HalfWidth + 0.1, Y, -1.631), 0.019, Trim);
			}
		}

		/**
		 * The looms' radius: 14 mm, a bundle of signal and power lines in a braided sleeve.
		 */
		constexpr double LoomRadius = 0.014;

		/**
		 * Four looms laid along the apron, lying on the deck and wandering a few centimetres as a laid cable does,
		 * gaffer-taped down across all four every 2.4 m (a 5 cm strip of matte tape, its ends pressed onto the deck
		 * either side).
		 */
		void AddLooms(FPlanModel& Model)
		{
			constexpr double FirstZ = 4.34;
			constexpr double Spacing = 0.055;
			const FRandomStream Wander(0x100A);

			// The points and the tapes each lie a step on from the last. A multiple of the step differs from that in
			// the last bit at the stage's middle, which is enough to change how the light settles in a picture.
			for (int32 Loom = 0; Loom < 4; ++Loom)
			{
				TArray<FVector> Route;
				double X = -40.0;

				for (int32 Point = 0; Point < 50; ++Point, X += 1.6)
				{
					Route.Add(FVector(X, DeckTop + LoomRadius, FirstZ + Spacing * Loom + Wander.FRandRange(-0.012, 0.012)));
				}

				Model.Cable(Route, LoomRadius, Loom == 2 ? Body : Matte);
			}

			const double Width = 3.0 * Spacing + 2.0 * LoomRadius + 0.08;
			double X = -38.4;

			for (int32 Tape = 0; Tape < 33; ++Tape, X += 2.4)
			{
				// Over the looms, then down to the deck at either end.
				Model.Block(FVector(X, DeckTop + 2.0 * LoomRadius + 0.0005, FirstZ + 1.5 * Spacing), FVector(0.05, 0.001, Width - 0.06), 0.0004, Matte);

				for (const double End : {-1.0, 1.0})
				{
					Model.Block(FVector(X, DeckTop + 0.0005, FirstZ + 1.5 * Spacing + End * (Width / 2.0 - 0.015)), FVector(0.05, 0.001, 0.03), 0.0004, Matte);
					Model.Block(FVector(X, DeckTop + LoomRadius, FirstZ + 1.5 * Spacing + End * (Width / 2.0 - 0.03)), FVector(0.05, 2.0 * LoomRadius, 0.001), 0.0004, Matte, FPlanModel::Turn(FVector::XAxisVector, End * 35.0));
				}
			}
		}

		/**
		 * One handrail of a booth stair, welded up of tubes: the rail bent from one, the knee rail and the posts ending
		 * inside it, and each foot in a socket on what it stands on.
		 */
		void AddHandrail(FPlanModel& Stair, const PropsLayout::FStairHandrail& Handrail)
		{
			Stair.BentTube(Handrail.Rail, PropsLayout::StairRailBend, PropsLayout::StairRailRadius, Trim);
			Stair.BentTube(Handrail.KneeRail, PropsLayout::StairRailBend, PropsLayout::StairKneeRailRadius, Trim);
			TArray<FVector> Feet = {Handrail.Rail[0], Handrail.Rail.Last()};

			for (const PropsLayout::FStairPost& Post : Handrail.Posts)
			{
				Stair.Rod(Post.Foot, Post.Top, PropsLayout::StairPostRadius, Trim);
				Feet.Add(Post.Foot);
			}

			for (const FVector& Foot : Feet)
			{
				Stair.Drum(Foot + FVector(0.0, 0.028, 0.0), FVector::YAxisVector, 0.033, 0.064, 0.003, Body);
			}
		}

		/**
		 * One stair from the deck up to the booth's platform: a landing turned toward the centre line, six treads with
		 * nosings, stringers and a handrail on either side.
		 */
		void AddStair(FPlanModel& Model, const int32 Side)
		{
			const FVector Origin = PropsLayout::Stair(Side);
			const double S = Side;
			FPlanModel Stair = FPlanModel::ForProp();
			// The landing level with the riser's top, so every height of the stair is the landing's or the deck's.
			const double Landing = VenueLayout::BoothRiserTop;
			Stair.Block(FVector(0.0, Landing - 0.063, -0.38), FVector(1.86, 0.13, 3.47), 0.038, Body);
			Stair.Block(FVector(-S * 1.35, Landing - 0.067, -1.13), FVector(0.91, 0.13, 2.19), 0.027, Body);

			// The stringers run 12 cm under the treads' tops, from the lowest tread to the landing's front legs.
			constexpr double LegZ = 1.22;
			const TArray<FVector> Treads = PropsLayout::StairTreads();
			const FVector StringerFoot(0.0, Treads[0].Y - 0.12, Treads[0].Z);
			const FVector Pitch = Treads[1] - Treads[0];
			const FVector StringerHead = StringerFoot + Pitch * (LegZ - StringerFoot.Z) / Pitch.Z;

			for (const double Face : {-1.0, 1.0})
			{
				Stair.Rod(FVector(Face * 0.861, DeckTop, -1.84), FVector(Face * 0.861, Landing - 0.091, -1.84), 0.05, Body);
				Stair.Rod(FVector(Face * 0.861, DeckTop, LegZ), FVector(Face * 0.861, Landing - 0.091, LegZ), 0.05, Body);
				Stair.Rod(FVector(Face * 0.861, DeckTop, LegZ), FVector(Face * 0.861, Landing - 0.117, -1.84), 0.027, Body);
				const FVector Flank(Face * 0.857, 0.0, 0.0);
				Stair.Rod(StringerFoot + Flank, StringerHead + Flank, 0.066, Body);
			}

			for (const bool bIsInner : {true, false})
			{
				AddHandrail(Stair, PropsLayout::StairHandrail(Side, bIsInner));
			}

			for (const FVector& Tread : Treads)
			{
				const double Y = Tread.Y - 0.046;
				const double Z = Tread.Z;
				Stair.Block(FVector(0.0, Y, Z), FVector(1.85, 0.092, PropsLayout::StairTreadDepth), 0.014, Body);

				// The tread's anti-slip grooves, its studs and its nosing.
				for (int32 Groove = -3; Groove <= 3; ++Groove)
				{
					Stair.Rod(FVector(-0.89, Y + 0.047, Z + 0.038 * Groove), FVector(0.89, Y + 0.047, Z + 0.038 * Groove), 0.004, Matte);
				}

				for (const double Face : {-1.0, 1.0})
				{
					for (const double End : {-1.0, 1.0})
					{
						Stair.Drum(FVector(Face * 0.809, Y + 0.05, Z + 0.126 * End), FVector::YAxisVector, 0.011, 0.007, 0.002, Trim);
					}

					Stair.Block(FVector(0.857 * Face, Y - 0.08, Z), FVector(0.066, 0.213, 0.325), 0.01, Matte);
				}

				Stair.Rod(FVector(-0.92, Y + 0.046, Z + 0.151), FVector(0.92, Y + 0.046, Z + 0.151), 0.012, Trim);
			}

			Model.Append(Stair, FTransform(Origin));
		}

		/**
		 * The risers' tiers: a matte block each, a nosing rod along its front edge and battens every 1.98 m.
		 */
		void AddRisers(FPlanModel& Model)
		{
			for (const PropsLayout::FRiserTier& Tier : PropsLayout::RiserTiers())
			{
				const double Top = DeckTop + Tier.Height;
				Model.Block(FVector(0.0, DeckTop + 0.5 * Tier.Height, Tier.Z), FVector(Tier.Width, Tier.Height, 2.48), 0.028, Matte);
				Model.Rod(FVector(-0.5 * Tier.Width, Top, Tier.Z + 1.236), FVector(0.5 * Tier.Width, Top, Tier.Z + 1.236), 0.019, Trim);

				for (int32 Batten = 0; Batten <= FMath::FloorToInt32(Tier.Width / 1.98); ++Batten)
				{
					Model.Block(FVector(1.98 * Batten - 0.5 * Tier.Width, DeckTop + 0.5 * Tier.Height, Tier.Z + 1.245), FVector(0.034, Tier.Height, 0.025), 0.0, Body);
				}
			}
		}

		/**
		 * The deck's edge rods along its sides, with tinted markers every 1.61 m.
		 */
		void AddDeckEdges(FPlanModel& Model)
		{
			// The rods lie on the deck, pressed a millimetre into its rubber-backed finish, and the markers clip over
			// them.
			const double EdgeRodY = DeckTop + 0.013;

			for (const double Side : {-1.0, 1.0})
			{
				for (const double X : {7.6, 18.3})
				{
					Model.Rod(FVector(Side * X, EdgeRodY, -8.6), FVector(Side * X, EdgeRodY, 4.23), 0.014, Trim);

					for (int32 Marker = 0; Marker < 8; ++Marker)
					{
						Model.Block(FVector(Side * X, EdgeRodY + 0.008, -8.0 + 1.61 * Marker), FVector(0.046, 0.023, 0.47), 0.008, FinishMaterialId(EFinish::StageTintedMarker));
					}
				}
			}
		}
	}

	FPlanModel PitUnit()
	{
		FPlanModel Model = FPlanModel::ForProp();
		Model.Block(FVector(0.0, 0.64, 0.0), FVector(1.963, 1.25, 1.12), 0.035, Body);

		for (const double Side : {-1.0, 1.0})
		{
			Model.Block(FVector(0.48 * Side, 0.647, 0.557), FVector(0.906, 1.096, 0.04), 0.015, FinishMaterialId(EFinish::PerforatedGrille));

			for (const double End : {-1.0, 1.0})
			{
				Model.Block(FVector(Side * 0.92, 0.642 + End * 0.45, 0.586), FVector(0.041, 0.134, 0.044), 0.012, Trim);
				Model.Block(FVector(Side * 0.48, 0.644 + End * 0.498, 0.586), FVector(0.74, 0.023, 0.024), 0.008, Matte);
			}

			Model.Block(FVector(Side * 0.48, 0.215, 0.585), FVector(0.116, 0.044, 0.009), 0.003, Trim);
		}

		Model.Block(FVector(0.0, 1.368, -0.084), FVector(1.996, 0.209, 1.43), 0.016, Matte);
		Model.Block(FVector(0.0, 1.431, 0.634), FVector(1.993, 0.043, 0.039), 0.012, Trim);

		for (int32 Lamp = -4; Lamp <= 4; ++Lamp)
		{
			Model.Drum(FVector(0.22 * Lamp, 1.36, 0.639), FVector::ZAxisVector, 0.012, 0.009, 0.002, Trim);
		}

		return Model;
	}

	FPlanModel Barricade()
	{
		FPlanModel Model = FPlanModel::ForProp();
		Model.Block(FVector(0.0, 0.575, 0.0), FVector(1.148, 1.048, 0.042), 0.016, FinishMaterialId(EFinish::PerforatedGrille));

		for (const double Side : {-1.0, 1.0})
		{
			Model.Rod(FVector(0.574 * Side, 0.024, 0.0), FVector(0.574 * Side, 1.134, 0.0), 0.028, Body);
			Model.Rod(FVector(0.552 * Side, 0.056, -0.655), FVector(0.552 * Side, 0.885, -0.038), 0.024, Body);
			Model.Rod(FVector(0.56 * Side, 0.064, -0.688), FVector(0.56 * Side, 0.064, 0.048), 0.027, Body);
			Model.Block(FVector(0.56 * Side, 0.064, -0.648), FVector(0.12, 0.128, 0.102), 0.017, Trim);
			Model.Drum(FVector(0.539 * Side, 0.982, -0.037), FVector::YAxisVector, 0.018, 0.024, 0.003, Trim);
		}

		Model.Rod(FVector(-0.59, PropsLayout::BarricadeRailHeight, 0.0), FVector(0.59, PropsLayout::BarricadeRailHeight, 0.0), PropsLayout::BarricadeRailRadius, Trim);
		Model.Rod(FVector(-0.59, 0.163, -0.048), FVector(0.59, 0.163, -0.048), 0.032, Body);
		return Model;
	}

	FPlanModel ApronLead()
	{
		FPlanModel Model = FPlanModel::ForProp();

		for (const double Side : {-1.0, 1.0})
		{
			Model.Cable({FVector(Side * 0.36, 1.57, 5.0), FVector(Side * 0.51, 1.55, 5.0), FVector(Side * 0.55, DeckTop + 0.013, 4.74), FVector(Side * 0.38, DeckTop + 0.013, 4.49), FVector(Side * 0.072, DeckTop + 0.028, 4.419)}, 0.013, Matte);
		}

		Model.Block(FVector(0.0, DeckTop + 0.056 / 2.0, 4.422), FVector(0.089, 0.056, 0.326), 0.012, Body);
		return Model;
	}

	FPlanModel FrontOfStage()
	{
		FPlanModel Model = FPlanModel::ForProp();
		AddFascia(Model);
		AddLooms(Model);

		for (const int32 Side : {-1, 1})
		{
			AddStair(Model, Side);
		}

		AddRisers(Model);
		AddDeckEdges(Model);
		return Model;
	}

	FPlanModel RiserTrim()
	{
		FPlanModel Model = FPlanModel::ForProp();

		for (const PropsLayout::FRiserTier& Tier : PropsLayout::RiserTiers())
		{
			Model.Block(FVector(0.0, DeckTop + Tier.Height - 0.087, Tier.Z + 1.25), FVector(Tier.Width, 0.055, 0.033), 0.0, 0);
		}

		return Model;
	}

	FPlanModel RiserEdgeLights()
	{
		FPlanModel Model = FPlanModel::ForProp();

		for (const PropsLayout::FRiserTier& Tier : PropsLayout::RiserTiers())
		{
			Model.Plane(FVector2D(Tier.Width, 0.035), FTransform(FVector(0.0, DeckTop + Tier.Height - 0.087, Tier.Z + 1.267)), 0, FMath::CeilToInt32(Tier.Width));
		}

		return Model;
	}
}
