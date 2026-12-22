#include "Venue/VenuePart.h"

#include "Components/InstancedStaticMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Containers/Map.h"

#include "ShowParameters.h"
#include "StageAssets.h"
#include "StageSpace.h"

namespace
{
	using namespace Perihelion;
	using namespace Perihelion::VenueLayout;

	/**
	 * A rail's or flown batten's state in a frame.
	 */
	const FTrussState& StateIn(const FShowFrame& Frame, const ECarrier Carrier, const int32 Index)
	{
		return Carrier == ECarrier::Rail ? Frame.Rails[Index] : Frame.Flown[Index];
	}

	/**
	 * A truss's transform in its carrier's frame.
	 */
	FTransform TrussTransform(const FTruss& Truss)
	{
		return FTransform(StageSpace::PlanTurn(FVector::ZAxisVector, Truss.RollDegrees), Truss.Centre);
	}

	/**
	 * A baffle's transform in the stage plan, lowered from its top edge by a share of its height: its slats spread as a
	 * blind's do.
	 */
	FTransform BaffleTransform(const FPanel& Baffle, const double Down)
	{
		return FTransform(FQuat::Identity, Baffle.Centre + FVector(0.0, Baffle.Height / 2.0, 0.0), FVector(1.0, Down, 1.0));
	}

	/**
	 * The name of a carrier's pieces: `Rail<index>` or `Flown<index>`, then what the piece is.
	 */
	FName CarrierPieceName(const ECarrier Carrier, const int32 Index, const TCHAR* const Piece)
	{
		return FName(FString::Printf(TEXT("%s%d%s"), Carrier == ECarrier::Rail ? TEXT("Rail") : TEXT("Flown"), Index, Piece));
	}
}

void UPerihelionVenuePart::Build()
{
	bHasShownCables = false;
	bIsSoloShown.Reset();
	BafflesShown.Reset();

	Screens.Reset();
	PictureShown.Reset();

	for (const TCHAR* const Mesh : {StageAssets::HallMesh, StageAssets::PlatformMesh, StageAssets::SteelMesh, StageAssets::FramesMesh})
	{
		NewMeshPiece(FName(Mesh), *this, Mesh);
	}

	AddScreen(NewMeshPiece(FName(StageAssets::ScreensMesh), *this, StageAssets::ScreensMesh));

	// The trusses that hang in the hall, one instanced piece per kind; the carriers' trusses, each with its frame and
	// its screen, hang from their carriers.
	TMap<FString, TArray<FTransform>> HallTrusses;

	for (const FTruss& Truss : Trusses())
	{
		if (Truss.Carrier == ECarrier::Fixed)
		{
			HallTrusses.FindOrAdd(StageAssets::TrussMesh(Truss.Type)).Add(TrussTransform(Truss));
			continue;
		}

		const bool bIsRail = Truss.Carrier == ECarrier::Rail;
		USceneComponent& Holder = Carrier(Truss.Carrier, Truss.CarrierIndex);
		NewMeshPiece(CarrierPieceName(Truss.Carrier, Truss.CarrierIndex, TEXT("Truss")), Holder, StageAssets::TrussMesh(Truss.Type), TrussTransform(Truss));
		NewMeshPiece(CarrierPieceName(Truss.Carrier, Truss.CarrierIndex, TEXT("Frame")), Holder, bIsRail ? StageAssets::RailStripMesh : StageAssets::BattenMesh);
		AddScreen(NewMeshPiece(CarrierPieceName(Truss.Carrier, Truss.CarrierIndex, TEXT("Screen")), Holder, bIsRail ? StageAssets::RailScreenMesh : StageAssets::BattenScreenMesh));
	}

	for (const TPair<FString, TArray<FTransform>>& Kind : HallTrusses)
	{
		NewInstancedPiece(FName(Kind.Key), *this, Kind.Key, Kind.Value);
	}

	TArray<FTransform> Placements;

	for (const FPaCabinet& Cabinet : PaCabinets())
	{
		Placements.Add(FTransform(StageSpace::PlanTurn(FVector::XAxisVector, Cabinet.TiltDegrees), Cabinet.Centre));
	}

	NewInstancedPiece(StageAssets::PaCabinetMesh, *this, StageAssets::PaCabinetMesh, Placements);
	Placements.Reset();

	for (const double X : PaArrays())
	{
		Placements.Add(FTransform(FVector(X, 0.0, 0.0)));
	}

	NewInstancedPiece(StageAssets::PaRiggingMesh, *this, StageAssets::PaRiggingMesh, Placements);
	Placements.Reset();

	for (const double X : RoofGirders())
	{
		Placements.Add(FTransform(FVector(X, RoofHeight, HallMiddle)));
	}

	NewInstancedPiece(StageAssets::RoofGirderMesh, *this, StageAssets::RoofGirderMesh, Placements);
	Placements.Reset();

	for (const FVector& Centre : RoofBraces())
	{
		Placements.Add(FTransform(Centre));
	}

	NewInstancedPiece(StageAssets::RoofBraceMesh, *this, StageAssets::RoofBraceMesh, Placements);

	// The columns are modelled on the house-right wall; house left's are the same turned about the vertical.
	Placements.Reset();

	for (const double Z : WallColumns())
	{
		Placements.Add(FTransform(FVector(0.0, 0.0, Z)));
		Placements.Add(FTransform(StageSpace::PlanTurn(FVector::YAxisVector, 180.0), FVector(0.0, 0.0, Z)));
	}

	NewInstancedPiece(StageAssets::WallColumnMesh, *this, StageAssets::WallColumnMesh, Placements);
	Placements.Reset();

	for (const FHoist& Hoist : Hoists())
	{
		Placements.Add(CableTransform(Hoist, RigLayout::RestState(Hoist.Carrier, Hoist.CarrierIndex)));
	}

	Cables = NewInstancedPiece(StageAssets::CableMesh, *this, StageAssets::CableMesh, Placements);
	Placements.Reset();

	for (const FPanel& Baffle : VenueLayout::Baffles())
	{
		Placements.Add(BaffleTransform(Baffle, 1.0));
	}

	Baffles = NewInstancedPiece(StageAssets::BaffleMesh, *this, StageAssets::BaffleMesh, Placements);

	if (Baffles)
	{
		Baffles->SetVisibility(false);
	}
}

void UPerihelionVenuePart::ShowFrame(const FShowFrame& Frame)
{
	if (Cables && (!bHasShownCables || Frame.Rails != RailsShown || Frame.Flown != FlownShown))
	{
		const TConstArrayView<FHoist> AllHoists = Hoists();

		for (int32 Hoist = 0; Hoist < HoistCount; ++Hoist)
		{
			const FHoist& Cable = AllHoists[Hoist];
			CableTransforms[Hoist] = StageSpace::Transform(CableTransform(Cable, StateIn(Frame, Cable.Carrier, Cable.CarrierIndex)));
		}

		// The instances' own update reaches the GPU scene as a delta; marking the render state dirty as well would
		// recreate the cables' scene proxy at the end of the frame.
		Cables->BatchUpdateInstancesTransforms(0, CableTransforms, false, false, true);
		RailsShown = Frame.Rails;
		FlownShown = Frame.Flown;
		bHasShownCables = true;
	}

	if (!bIsSoloShown.IsSet() || *bIsSoloShown != Frame.Show.bIsSolo)
	{
		bIsSoloShown = Frame.Show.bIsSolo;
		BafflesShown.Reset();
		SetVisibility(!Frame.Show.bIsSolo, true);
	}

	const double BafflesDown = Frame.Show.bIsSolo ? 0.0 : Frame.Show.BafflesDown;

	if (Baffles && (!BafflesShown.IsSet() || *BafflesShown != BafflesDown))
	{
		BafflesShown = BafflesDown;
		Baffles->SetVisibility(BafflesDown > 0.0);

		for (int32 Baffle = 0; BafflesDown > 0.0 && Baffle < VenueLayout::Baffles().Num(); ++Baffle)
		{
			Baffles->UpdateInstanceTransform(Baffle, StageSpace::Transform(BaffleTransform(VenueLayout::Baffles()[Baffle], BafflesDown)), false, false, true);
		}
	}

	// The screens' light follows their picture into the hall: Lumen captures it again whenever the frame changed what
	// they show.
	const FScreenPicture Picture{Frame.Show.Clock.Seconds, Frame.Show.Screens, Frame.Show.Palette.Primary, Frame.Show.Palette.Secondary};

	if (!PictureShown.IsSet() || !(*PictureShown == Picture))
	{
		PictureShown = Picture;

		for (UStaticMeshComponent* const Screen : Screens)
		{
			ShowParameters::RecaptureLight(*Screen);
		}
	}
}

void UPerihelionVenuePart::AddScreen(UStaticMeshComponent* const Screen)
{
	if (Screen)
	{
		Screens.Add(Screen);
	}
}

bool UPerihelionVenuePart::FScreenPicture::operator==(const FScreenPicture& Other) const
{
	const FScreenState& A = Screens;
	const FScreenState& B = Other.Screens;

	return Seconds == Other.Seconds && A.Look == B.Look && A.NextLook == B.NextLook && A.ActCross == B.ActCross && A.Motif == B.Motif && A.MotifLevel == B.MotifLevel && A.BackdropLevel == B.BackdropLevel && A.WallLevel == B.WallLevel &&
		   Primary == Other.Primary && Secondary == Other.Secondary;
}
