#include "RigSolids.h"

#include "PropsLayout.h"
#include "StageSpace.h"
#include "VenueLayout.h"

namespace Perihelion
{
	namespace
	{
		using StageSpace::PlanTurn;

		/**
		 * A PA cabinet's size, metres.
		 */
		const FVector CabinetSize(1.52, 0.553, 1.02);

		/**
		 * How thick a screen and a baffle are taken to be, metres: a panel, its frame and its rigging.
		 */
		constexpr double PanelThickness = 0.12;

		/**
		 * The box round a truss of a kind, which runs along its own x.
		 */
		FVector HalfSizeOf(const VenueLayout::FTrussType& Type)
		{
			const VenueLayout::FTrussSection Section = VenueLayout::TrussSection(Type.Section);

			return FVector(Type.Length, Section.Height + 2.0 * Section.ChordRadius, Section.Depth + 2.0 * Section.ChordRadius) / 2.0;
		}

		/**
		 * The box round a flat face.
		 */
		FRigSolid PanelSolid(const VenueLayout::FPanel& Panel)
		{
			return {.Centre = Panel.Centre, .HalfSize = FVector(Panel.Width, Panel.Height, PanelThickness) / 2.0};
		}

		/**
		 * The solids that stand still: the hall's trusses, the props' masts and stands, the PA and the booth.
		 */
		TArray<FRigSolid> StandingSolids()
		{
			TArray<FRigSolid> Solids;

			for (const VenueLayout::FTruss& Truss : VenueLayout::Trusses())
			{
				if (Truss.Carrier == ECarrier::Fixed)
				{
					Solids.Add({.Centre = Truss.Centre, .Turn = PlanTurn(FVector::ZAxisVector, Truss.RollDegrees), .HalfSize = HalfSizeOf(Truss.Type)});
				}
			}

			for (const PropsLayout::FTrussPlacement& Truss : PropsLayout::MountTrusses())
			{
				Solids.Add({.Centre = Truss.Placement.GetTranslation(), .Turn = Truss.Placement.GetRotation(), .HalfSize = HalfSizeOf(Truss.Type)});
			}

			for (const VenueLayout::FPaCabinet& Cabinet : VenueLayout::PaCabinets())
			{
				Solids.Add({.Centre = Cabinet.Centre, .Turn = PlanTurn(FVector::XAxisVector, Cabinet.TiltDegrees), .HalfSize = CabinetSize / 2.0});
			}

			Solids.Add({.Centre = VenueLayout::BoothBlockCentre, .HalfSize = VenueLayout::BoothBlockSize / 2.0});

			return Solids;
		}
	}

	TOptional<double> FRigSolid::DistanceAlong(const FVector& Origin, const FVector& Direction) const
	{
		const FVector From = Turn.UnrotateVector(Origin - Centre);
		const FVector Along = Turn.UnrotateVector(Direction);
		double Enters = -TNumericLimits<double>::Max();
		double Leaves = TNumericLimits<double>::Max();

		for (int32 Axis = 0; Axis < 3; ++Axis)
		{
			if (FMath::IsNearlyZero(Along[Axis]))
			{
				if (FMath::Abs(From[Axis]) > HalfSize[Axis])
				{
					return {};
				}

				continue;
			}

			const double Middle = -From[Axis] / Along[Axis];
			const double Half = HalfSize[Axis] / FMath::Abs(Along[Axis]);
			Enters = FMath::Max(Enters, Middle - Half);
			Leaves = FMath::Min(Leaves, Middle + Half);
		}

		return Enters > 0.0 && Enters <= Leaves ? TOptional<double>(Enters) : TOptional<double>();
	}

	FRigSolids::FRigSolids() : Solids(StandingSolids()), StandingCount(Solids.Num())
	{
		// Each carrier's truss, and its screens in front of it (a rail's one, a flown batten's two), in the carrier's frame.
		for (const VenueLayout::FTruss& Truss : VenueLayout::Trusses())
		{
			if (Truss.Carrier == ECarrier::Fixed)
			{
				continue;
			}

			const bool bIsRail = Truss.Carrier == ECarrier::Rail;
			Carried.Add({.Solid = {.Centre = Truss.Centre, .HalfSize = HalfSizeOf(Truss.Type)}, .Carrier = Truss.Carrier, .CarrierIndex = Truss.CarrierIndex});

			VenueLayout::FPanel Screen = bIsRail ? VenueLayout::RailScreen() : VenueLayout::BattenScreen();
			Carried.Add({.Solid = PanelSolid(Screen), .Carrier = Truss.Carrier, .CarrierIndex = Truss.CarrierIndex});

			if (!bIsRail)
			{
				Screen.Centre.Z = -Screen.Centre.Z;
				Carried.Add({.Solid = PanelSolid(Screen), .Carrier = Truss.Carrier, .CarrierIndex = Truss.CarrierIndex});
			}
		}

		Solids.AddDefaulted(Carried.Num());

		for (const VenueLayout::FPanel& Baffle : VenueLayout::Baffles())
		{
			Solids.Add(PanelSolid(Baffle));
		}

		Pose(FShowFrame());
	}

	void FRigSolids::Pose(const FShowFrame& Frame)
	{
		for (int32 Index = 0; Index < Carried.Num(); ++Index)
		{
			const FCarried& Piece = Carried[Index];
			const FTrussState& State = Piece.Carrier == ECarrier::Rail ? Frame.Rails[Piece.CarrierIndex] : Frame.Flown[Piece.CarrierIndex];
			const FTransform Hung = RigLayout::CarrierTransform(Piece.Carrier, Piece.CarrierIndex, State);
			Solids[StandingCount + Index] = {.Centre = Hung.TransformPosition(Piece.Solid.Centre), .Turn = Hung.GetRotation() * Piece.Solid.Turn, .HalfSize = Piece.Solid.HalfSize};
		}

		const double Down = Frame.Show.BafflesDown;
		const TConstArrayView<VenueLayout::FPanel> Baffles = VenueLayout::Baffles();

		for (int32 Index = 0; Index < Baffles.Num(); ++Index)
		{
			// A baffle comes down from its top edge, as far as it hangs.
			FRigSolid Whole = PanelSolid(Baffles[Index]);
			Whole.Centre.Y += Whole.HalfSize.Y * (1.0 - Down);
			Whole.HalfSize.Y *= Down;
			Solids[StandingCount + Carried.Num() + Index] = Whole;
		}

		ShownCount = Down > 0.0 ? Solids.Num() : StandingCount + Carried.Num();
	}

	TConstArrayView<FRigSolid> FRigSolids::All() const
	{
		return MakeArrayView(Solids.GetData(), ShownCount);
	}
}
