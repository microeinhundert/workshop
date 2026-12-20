#include "Props/FrontOfStageMeshes.h"

#include "Math/RandomStream.h"

#include "PropsLayout.h"

namespace Perihelion::FrontOfStageMeshes
{
	namespace
	{
		constexpr int32 Body = FinishMaterialId(EFinish::CoatedBody);
		constexpr int32 Trim = FinishMaterialId(EFinish::MachinedTrim);
		constexpr int32 Matte = FinishMaterialId(EFinish::Matte);

		/** The frame behind and around the booth's LED front panel (`VenueLayout::BoothScreen`): a service shell, edge rods and the panel's module ribs. */
		void AddFascia(FPlanModel& Model)
		{
			const VenueLayout::FPanel Panel = VenueLayout::BoothScreen();
			const FVector FasciaCentre = Panel.Centre;
			const FVector2D FasciaSize(Panel.Width, Panel.Height);
			const FVector2D Half = 0.5 * FasciaSize;
			const double Top = FasciaCentre.Y + Half.Y;
			Model.Block(FasciaCentre + FVector(0.0, 0.0, -0.116), FVector(FasciaSize.X + 0.076, FasciaSize.Y + 0.085, 0.204), 0.028, Matte);

			for (const double Side : {-1.0, 1.0})
			{
				Model.Rod(FasciaCentre + FVector(Side * (Half.X + 0.019), -Half.Y, 0.006), FasciaCentre + FVector(Side * (Half.X + 0.019), Half.Y, 0.006), 0.017, Trim);
				Model.Rod(FasciaCentre + FVector(-Half.X, Side * (Half.Y + 0.021), 0.0), FasciaCentre + FVector(Half.X, Side * (Half.Y + 0.021), 0.0), 0.021, Trim);
			}

			for (int32 Module = 0; Module < 9; ++Module)
			{
				Model.Block(FasciaCentre + FVector(Module + 0.5 - Half.X, 0.0, -0.235), FVector(0.06, FasciaSize.Y, 0.073), 0.0, Body);
			}

			for (int32 Module = 0; Module < 2; ++Module)
			{
				Model.Block(FasciaCentre + FVector(0.0, Module + 0.5 - Half.Y, -0.25), FVector(FasciaSize.X, 0.052, 0.095), 0.0, Body);
			}

			// The trim posts either side of the panel, clear of its edge rods, with their brackets and the rods back to the shell; the kick rail along the deck and the two rails of the lip
			// over the desk's front edge, clear of the panel's top row.
			for (const double Side : {-1.0, 1.0})
			{
				const double X = (Half.X + 0.07) * Side;
				Model.Rod(FVector(X, 1.48, -1.63), FVector(X, Top + 0.091, -1.63), 0.035, Trim);

				for (int32 Bracket = 0; Bracket < 5; ++Bracket)
				{
					Model.Block(FVector(X, 1.57 + 0.43 * Bracket, -1.624), FVector(0.093, 0.092, 0.057), 0.013, Body);
				}

				for (int32 Strut = 0; Strut < 4; ++Strut)
				{
					Model.Rod(FVector(X, 1.56 + 0.48 * Strut, -2.98), FVector(X, 1.56 + 0.48 * Strut, -1.65), 0.021, Body);
				}
			}

			for (const double Y : {1.49, Top + 0.04, Top + 0.093})
			{
				Model.Rod(FVector(-Half.X - 0.1, Y, -1.631), FVector(Half.X + 0.1, Y, -1.631), 0.019, Trim);
			}
		}

		/** Four signal looms laid along the apron, each wandering a few centimetres as a laid cable does. */
		void AddLooms(FPlanModel& Model)
		{
			FRandomStream Wander(0x100A);

			for (int32 Loom = 0; Loom < 4; ++Loom)
			{
				TArray<FVector> Route;

				for (double X = -40.0; X <= 40.0; X += 1.6)
				{
					Route.Add(FVector(X, 1.49 + 0.004 * Loom + Wander.FRandRange(0.0, 0.012), 4.34 + 0.055 * Loom + Wander.FRandRange(-0.05, 0.05)));
				}

				Model.Cable(Route, 0.014, Loom == 2 ? Body : Matte);
			}
		}

		/** One stair from the deck up to the booth's platform: a landing turned toward the centre line, six treads with nosings, stringers, posts and a handrail on the outer side. */
		void AddStair(FPlanModel& Model, const int32 Side)
		{
			const FVector Origin = PropsLayout::Stair(Side);
			const double S = Side;
			FPlanModel Stair = FPlanModel::ForProp();
			Stair.Block(FVector(0.0, 2.384, -0.38), FVector(1.86, 0.13, 3.47), 0.038, Body);
			Stair.Block(FVector(-S * 1.35, 2.38, -1.13), FVector(0.91, 0.13, 2.19), 0.027, Body);

			for (const double Face : {-1.0, 1.0})
			{
				Stair.Rod(FVector(Face * 0.861, 1.47, -1.84), FVector(Face * 0.861, 2.356, -1.84), 0.05, Body);
				Stair.Rod(FVector(Face * 0.861, 1.47, 1.22), FVector(Face * 0.861, 2.356, 1.22), 0.05, Body);
				Stair.Rod(FVector(Face * 0.861, 1.47, 1.22), FVector(Face * 0.861, 2.33, -1.84), 0.027, Body);
				Stair.Rod(FVector(0.9 * Face, 2.39, 3.12), FVector(0.9 * Face, 3.21, 1.51), 0.026, Trim);
				Stair.Rod(FVector(Face * 0.857, 1.47, 3.12), FVector(Face * 0.857, 2.32, 1.34), 0.066, Body);
			}

			Stair.Rod(FVector(S * 0.9, 3.21, 1.51), FVector(S * 0.9, 3.21, -1.95), 0.026, Trim);
			Stair.Rod(FVector(S * 0.9, 3.21, -1.95), FVector(S * 0.9, 2.4, -1.95), 0.026, Trim);

			for (int32 Tread = 0; Tread < 6; ++Tread)
			{
				const double Y = 1.53 + 0.164 * Tread;
				const double Z = 3.12 - 0.322 * Tread;
				Stair.Block(FVector(0.0, Y, Z), FVector(1.85, 0.092, 0.336), 0.014, Body);

				// The tread's anti-slip grooves, its studs and its nosing.
				for (int32 Groove = -3; Groove <= 3; ++Groove)
				{
					Stair.Rod(FVector(-0.89, Y + 0.047, Z + 0.038 * Groove), FVector(0.89, Y + 0.047, Z + 0.038 * Groove), 0.004, Matte);
				}

				for (const double Face : {-1.0, 1.0})
				{
					for (const double End : {-1.0, 1.0})
					{
						Stair.Drum(FVector(Face * 0.809, Y + 0.05, Z + 0.126 * End), FVector::YAxisVector, 0.011, 0.007, 0.002, Trim, 16);
					}

					Stair.Block(FVector(0.857 * Face, Y - 0.08, Z), FVector(0.066, 0.213, 0.325), 0.01, Matte);

					if (Tread == 0 || Tread == 5)
					{
						Stair.Rod(FVector(Face * 0.9, Y, Z), FVector(Face * 0.9, Y + 0.86, Z), 0.024, Body);
					}
				}

				Stair.Rod(FVector(-0.92, Y + 0.046, Z + 0.151), FVector(0.92, Y + 0.046, Z + 0.151), 0.012, Trim);
			}

			Model.Append(Stair, FTransform(Origin));
		}

		/** The risers' tiers: a matte block each, a nosing rod along its front edge and battens every 1.98 m. */
		void AddRisers(FPlanModel& Model)
		{
			for (const PropsLayout::FRiserTier& Tier : PropsLayout::RiserTiers())
			{
				const double Top = PropsLayout::DeckHeight + Tier.Height;
				Model.Block(FVector(0.0, PropsLayout::DeckHeight + 0.5 * Tier.Height, Tier.Z), FVector(Tier.Width, Tier.Height, 2.48), 0.028, Matte);
				Model.Rod(FVector(-0.5 * Tier.Width, Top, Tier.Z + 1.236), FVector(0.5 * Tier.Width, Top, Tier.Z + 1.236), 0.019, Trim);

				for (double X = -0.5 * Tier.Width; X <= 0.5 * Tier.Width; X += 1.98)
				{
					Model.Block(FVector(X, PropsLayout::DeckHeight + 0.5 * Tier.Height, Tier.Z + 1.245), FVector(0.034, Tier.Height, 0.025), 0.0, Body);
				}
			}
		}

		/** The deck's edge rods along its sides, with tinted markers every 1.61 m. */
		void AddDeckEdges(FPlanModel& Model)
		{
			for (const double Side : {-1.0, 1.0})
			{
				for (const double X : {7.6, 18.3})
				{
					Model.Rod(FVector(Side * X, 1.483, -8.6), FVector(Side * X, 1.483, 4.23), 0.014, Trim);

					for (int32 Marker = 0; Marker < 8; ++Marker)
					{
						Model.Block(FVector(Side * X, 1.491, -8.0 + 1.61 * Marker), FVector(0.046, 0.023, 0.47), 0.008, FinishMaterialId(EFinish::StageTintedMarker));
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
			Model.Drum(FVector(0.22 * Lamp, 1.36, 0.639), FVector::ZAxisVector, 0.012, 0.009, 0.002, Trim, 16);
		}

		return Model;
	}

	FPlanModel Barricade()
	{
		FPlanModel Model = FPlanModel::ForProp();
		Model.Block(FVector(0.0, 0.558, 0.0), FVector(1.148, 1.014, 0.042), 0.016, FinishMaterialId(EFinish::PerforatedGrille));

		for (const double Side : {-1.0, 1.0})
		{
			Model.Rod(FVector(0.574 * Side, 0.024, 0.0), FVector(0.574 * Side, 1.134, 0.0), 0.028, Body);
			Model.Rod(FVector(0.552 * Side, 0.056, -0.655), FVector(0.552 * Side, 0.885, -0.038), 0.024, Body);
			Model.Rod(FVector(0.56 * Side, 0.064, -0.688), FVector(0.56 * Side, 0.064, 0.048), 0.027, Body);
			Model.Block(FVector(0.56 * Side, 0.064, -0.648), FVector(0.12, 0.128, 0.102), 0.017, Trim);
			Model.Drum(FVector(0.539 * Side, 0.982, -0.037), FVector::YAxisVector, 0.018, 0.024, 0.003, Trim);
		}

		Model.Rod(FVector(-0.59, 1.127, 0.0), FVector(0.59, 1.127, 0.0), 0.056, Trim);
		Model.Rod(FVector(-0.59, 0.163, -0.048), FVector(0.59, 0.163, -0.048), 0.032, Body);
		return Model;
	}

	FPlanModel ApronLead()
	{
		FPlanModel Model = FPlanModel::ForProp();

		for (const double Side : {-1.0, 1.0})
		{
			Model.Cable({FVector(Side * 0.36, 1.57, 5.0), FVector(Side * 0.51, 1.55, 5.0), FVector(Side * 0.55, 1.493, 4.74), FVector(Side * 0.38, 1.493, 4.49), FVector(Side * 0.072, 1.502, 4.419)}, 0.013, Matte);
		}

		Model.Block(FVector(0.0, 1.513, 4.422), FVector(0.089, 0.056, 0.326), 0.012, Body);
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
			Model.Block(FVector(0.0, PropsLayout::DeckHeight + Tier.Height - 0.087, Tier.Z + 1.25), FVector(Tier.Width, 0.055, 0.033), 0.0, 0);
		}

		return Model;
	}

	FPlanModel RiserEdgeLights()
	{
		FPlanModel Model = FPlanModel::ForProp();

		for (const PropsLayout::FRiserTier& Tier : PropsLayout::RiserTiers())
		{
			Model.Plane(FVector2D(Tier.Width, 0.035), FTransform(FVector(0.0, PropsLayout::DeckHeight + Tier.Height - 0.087, Tier.Z + 1.267)), 0, FMath::CeilToInt32(Tier.Width));
		}

		return Model;
	}
}
