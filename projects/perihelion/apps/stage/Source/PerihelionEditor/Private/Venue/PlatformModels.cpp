#include "Venue/VenueModels.h"

#include "DynamicMesh/DynamicMesh3.h"
#include "DynamicMesh/DynamicMeshAttributeSet.h"

#include "HallLayout.h"

namespace Perihelion::VenueModels
{
	namespace
	{
		using namespace VenueLayout;

		/**
		 * The slats of a baffle's louvre, across the panel's height.
		 */
		constexpr int32 BaffleSlats = 15;

		/**
		 * How far each slat is tilted, degrees.
		 */
		constexpr double BaffleSlatTiltDegrees = 35.0;

		/**
		 * How far apart the mullions stand that hold the slats, metres.
		 */
		constexpr double BaffleMullionSpacing = 2.5;
	}

	FPlanModel Hall()
	{
		constexpr int32 Floor = static_cast<int32>(EHallSurface::Floor);
		constexpr int32 Concrete = static_cast<int32>(EHallSurface::Concrete);
		// The wall runs up behind the first back balcony's fascia, and stops at each portal's own walls.
		constexpr double WallTop = 3.6;
		constexpr double Mouth = HallLayout::PortalWidth / 2.0 + 0.2;
		const double RakeRun = BackWall - RakeStart;
		FPlanModel Hall = FPlanModel::ForStructure();

		Hall.Block(FVector(0.0, -FloorThickness / 2.0, HallMiddle), FVector(FloorWidth, FloorThickness, HallLength), 0.01, Floor);
		Hall.Block(FVector(0.0, RakeRun * RakeSlope / 2.0 - RakeThickness / 2.0, RakeStart + RakeRun / 2.0), FVector(RakeWidth, RakeThickness, RakeRun * FMath::Sqrt(1.0 + RakeSlope * RakeSlope)), 0.0, Floor,
			FPlanModel::Turn(FVector::XAxisVector, -FMath::RadiansToDegrees(FMath::Atan(RakeSlope))));

		TArray<double> Portals;

		for (const HallLayout::FExit& Exit : HallLayout::FloorExits())
		{
			if (Exit.Threshold.Z >= HallLayout::BackStandFront)
			{
				Portals.Add(Exit.Threshold.X);
			}
		}

		Portals.Sort();
		double From = -BackWallWidth / 2.0;

		for (int32 Portal = 0; Portal <= Portals.Num(); ++Portal)
		{
			const double To = Portal < Portals.Num() ? Portals[Portal] - Mouth : BackWallWidth / 2.0;
			Hall.Block(FVector((From + To) / 2.0, WallTop / 2.0, BackWall + BackWallThickness / 2.0), FVector(To - From, WallTop, BackWallThickness), 0.008, Concrete);
			From = Portal < Portals.Num() ? Portals[Portal] + Mouth : To;
		}

		return Hall;
	}

	FPlanModel Platform()
	{
		constexpr int32 Black = static_cast<int32>(EPlatformSurface::Black);
		constexpr int32 Rubber = static_cast<int32>(EPlatformSurface::Rubber);
		const double Under = DeckTop - DeckPanelThickness;
		const double Downstage = PlatformCentreZ + PlatformDepth / 2.0;
		const int32 Rows = FMath::RoundToInt32(PlatformDepth / DeckPanelWidth);
		const int32 FullPanels = FMath::FloorToInt32(PlatformWidth / DeckPanelLength) - 1;
		const double EndPanel = (PlatformWidth - FullPanels * DeckPanelLength) / 2.0;
		FPlanModel Platform = FPlanModel::ForStructure();

		Platform.Block(FVector(0.0, Under / 2.0, PlatformCentreZ), FVector(PlatformWidth, Under, PlatformDepth), 0.006, Black);

		// The panels, modelled apart so only their own tops turn to deck.
		FPlanModel Deck = FPlanModel::ForStructure();

		for (int32 Row = 0; Row < Rows; ++Row)
		{
			const double Z = Downstage - (Row + 0.5) * DeckPanelWidth;

			for (int32 Panel = 0; Panel < FullPanels; ++Panel)
			{
				Deck.Block(FVector((Panel + 0.5) * DeckPanelLength - FullPanels * DeckPanelLength / 2.0, DeckTop - DeckPanelThickness / 2.0, Z), FVector(DeckPanelLength, DeckPanelThickness, DeckPanelWidth), 0.003, Black);
			}

			for (const double Side : {-1.0, 1.0})
			{
				Deck.Block(FVector(Side * (PlatformWidth - EndPanel) / 2.0, DeckTop - DeckPanelThickness / 2.0, Z), FVector(EndPanel, DeckPanelThickness, DeckPanelWidth), 0.003, Black);
			}
		}

		Deck.Reshape([](UE::Geometry::FDynamicMesh3& Mesh) {
			UE::Geometry::FDynamicMeshMaterialAttribute* const MaterialIds = Mesh.Attributes()->GetMaterialID();

			for (const int32 Triangle : Mesh.TriangleIndicesItr())
			{
				if (Mesh.GetTriNormal(Triangle).Y > 0.99)
				{
					MaterialIds->SetValue(Triangle, static_cast<int32>(EPlatformSurface::Deck));
				}
			}
		});
		Platform.Append(Deck);

		// The nosing: an angle of rubber over the downstage lip, on the deck and down its face.
		Platform.Block(FVector(0.0, DeckTop + NosingThickness / 2.0, Downstage - NosingTop / 2.0 + NosingThickness), FVector(PlatformWidth, NosingThickness, NosingTop), 0.0015, Rubber);
		Platform.Block(FVector(0.0, DeckTop + NosingThickness - NosingFace / 2.0, Downstage + NosingThickness / 2.0), FVector(PlatformWidth, NosingFace, NosingThickness), 0.0015, Rubber);

		Platform.Block(BoothBlockCentre, BoothBlockSize, BoothBlockEdgeRadius, Black);

		return Platform;
	}

	FPlanModel Baffle()
	{
		FPlanModel Model = FPlanModel::ForStructure();
		const FQuat SlatTilt = FPlanModel::Turn(FVector::XAxisVector, BaffleSlatTiltDegrees);
		const FPanel& Panel = VenueLayout::Baffles()[0];
		const FVector Centre(0.0, -Panel.Height / 2.0, 0.0);
		const double Pitch = Panel.Height / BaffleSlats;
		const int32 Mullions = FMath::RoundToInt32(Panel.Width / BaffleMullionSpacing);

		for (int32 Slat = 0; Slat < BaffleSlats; ++Slat)
		{
			Model.Block(Centre + FVector(0.0, (Slat + 0.5) * Pitch - Panel.Height / 2.0, 0.0), FVector(Panel.Width, Pitch * 0.8, 0.02), 0.0, 0, SlatTilt);
		}

		for (const double Edge : {-0.5, 0.5})
		{
			Model.Block(Centre + FVector(0.0, Edge * Panel.Height, 0.0), FVector(Panel.Width, 0.06, 0.08), 0.0, 0);
		}

		for (int32 Mullion = 0; Mullion <= Mullions; ++Mullion)
		{
			Model.Block(Centre + FVector(Mullion * BaffleMullionSpacing - Panel.Width / 2.0, 0.0, 0.0), FVector(0.065, Panel.Height, 0.08), 0.0, 0);
		}

		return Model;
	}
}
