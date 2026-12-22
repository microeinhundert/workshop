#include "Venue/VenueModels.h"

#include "DynamicMesh/DynamicMesh3.h"
#include "DynamicMesh/DynamicMeshAttributeSet.h"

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
		constexpr int32 Wall = static_cast<int32>(EHallSurface::Wall);
		constexpr int32 Ceiling = static_cast<int32>(EHallSurface::Ceiling);
		constexpr int32 Black = static_cast<int32>(EHallSurface::Black);
		constexpr double Shell = 0.3;
		const double RakeRun = BackWall - RakeStart;
		FPlanModel Hall = FPlanModel::ForStructure();

		Hall.Block(FVector(0.0, -FloorThickness / 2.0, HallMiddle), FVector(FloorWidth, FloorThickness, HallLength), 0.01, Floor);
		Hall.Block(FVector(0.0, RakeRun * RakeSlope / 2.0 - RakeThickness / 2.0, RakeStart + RakeRun / 2.0), FVector(RakeWidth, RakeThickness, RakeRun * FMath::Sqrt(1.0 + RakeSlope * RakeSlope)), 0.0, Floor,
			FPlanModel::Turn(FVector::XAxisVector, -FMath::RadiansToDegrees(FMath::Atan(RakeSlope))));

		for (const double Side : {-1.0, 1.0})
		{
			Hall.Block(FVector(Side * (SideWall + Shell / 2.0), (CeilingHeight + Shell) / 2.0, HallMiddle), FVector(Shell, CeilingHeight + Shell, HallLength), 0.01, Wall);
		}

		Hall.Block(FVector(0.0, CeilingHeight + Shell / 2.0, HallMiddle), FVector(81.0, Shell, HallLength), 0.01, Ceiling);
		Hall.Block(FVector(0.0, CeilingHeight / 2.0, BackWall + BackWallThickness / 2.0), FVector(BackWallWidth, CeilingHeight, BackWallThickness), 0.01, Black);

		for (int32 Balcony = 0; Balcony < BalconyCount; ++Balcony)
		{
			const double Height = FirstBalconyHeight + BalconySpacing * Balcony;

			Hall.Block(FVector(0.0, Height, BackWall), FVector(BackBalconyWidth, 1.3, 1.0), 0.01, Black);

			for (const double Side : {-1.0, 1.0})
			{
				Hall.Block(FVector(Side * SideWall, Height, (BackWall + SideBalconyStart) / 2.0), FVector(2.0, 1.3, BackWall - SideBalconyStart), 0.01, Black);
			}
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

	FPlanModel RoofGirder()
	{
		FPlanModel Girder = FPlanModel::ForStructure();

		Girder.Block(FVector::ZeroVector, FVector(0.31, 1.22, HallLength), 0.008, FinishMaterialId(EFinish::Matte));

		for (const double Flange : {-0.57, 0.57})
		{
			Girder.Block(FVector(0.0, Flange, 0.0), FVector(0.65, 0.085, HallLength), 0.008, FinishMaterialId(EFinish::CoatedBody));
		}

		return Girder;
	}

	FPlanModel RoofBrace()
	{
		FPlanModel Brace = FPlanModel::ForStructure();
		const double Half = RoofGirderSpacing / 2.0;
		const double Rise = RoofBraceRise / 2.0;

		Brace.Rod(FVector(-Half, -Rise, 0.0), FVector(Half, Rise, 0.0), RoofBraceRadius, FinishMaterialId(EFinish::CoatedBody));
		Brace.Rod(FVector(-Half, Rise, 0.0), FVector(Half, -Rise, 0.0), RoofBraceRadius, FinishMaterialId(EFinish::CoatedBody));

		return Brace;
	}

	FPlanModel WallColumn()
	{
		FPlanModel Column = FPlanModel::ForStructure();
		constexpr int32 Matte = FinishMaterialId(EFinish::Matte);

		Column.Block(FVector(32.67, 11.56, 0.0), FVector(0.69, 23.14, 0.42), 0.008, Matte);
		Column.Block(FVector(31.4, RoofHeight, 0.0), FVector(2.7, 0.45, 0.4), 0.008, FinishMaterialId(EFinish::CoatedBody));
		Column.Block(FVector(32.34, 2.4, 0.0), FVector(0.64, 3.8, 0.26), 0.008, Matte);
		Column.Block(FVector(32.11, 4.35, 0.0), FVector(0.51, 0.31, 0.74), 0.008, Matte);
		Column.Block(FVector(32.06, 2.4, 0.0), FVector(0.15, 3.8, 2.44), 0.006, Matte);
		Column.Block(FVector(31.95, 4.41, 0.0), FVector(0.082, 0.23, 0.69), 0.0, FinishMaterialId(EFinish::LitControlGreen));

		return Column;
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
