#include "Props/ConfettiCannonMesh.h"

#include "ConfettiCannons.h"
#include "Finish.h"
#include "VenueLayout.h"

namespace Perihelion::ConfettiCannonMesh
{
	namespace
	{
		using namespace ConfettiCannons;

		/**
		 * The material id of the coated frame, tank and valve.
		 */
		constexpr int32 Body = FinishMaterialId(EFinish::CoatedBody);

		/**
		 * The material id of the couplers, tubes, bolts and unions.
		 */
		constexpr int32 Trim = FinishMaterialId(EFinish::MachinedTrim);

		/**
		 * The material id of the barrels' steel.
		 */
		constexpr int32 Steel = FinishMaterialId(EFinish::BrushedAluminium);

		/**
		 * The material id of hoses, leads, hand wheels and the dark inside a barrel.
		 */
		constexpr int32 Matte = FinishMaterialId(EFinish::Matte);

		/**
		 * The material id of the gauge's glass.
		 */
		constexpr int32 Glass = FinishMaterialId(EFinish::LensGlass);

		/**
		 * How thick a barrel's wall is, metres.
		 */
		constexpr double Wall = 0.004;

		/**
		 * How far off the middle the frame's side plates stand, metres.
		 */
		constexpr double PlateOffset = 0.205;

		/**
		 * The middle of the tank, over the breeches and behind the pivot.
		 */
		const FVector Tank(0.0, -0.215, -0.13);

		/**
		 * One barrel along +z from its breech at the origin: its tube, open at the muzzle, the bands that hold it and
		 * the flange its hose is bolted to.
		 */
		FPlanModel Barrel()
		{
			constexpr double Inside = Bore / 2.0;
			constexpr double Outside = Inside + Wall;
			FPlanModel Model = FPlanModel::ForProp();
			const FVector2D Tube[] = {{0.0, 0.0}, {Outside, 0.0}, {Outside, BarrelLength - 0.012}, {Outside + 0.004, BarrelLength - 0.009}, {Outside + 0.004, BarrelLength}, {Inside, BarrelLength}, {Inside, 0.09}, {0.0, 0.09}};
			Model.Turned(FVector::ZeroVector, FVector::ZAxisVector, Tube, Steel);
			Model.Drum(FVector(0.0, 0.0, BarrelLength - 0.11), FVector::ZAxisVector, Inside - 0.0005, 0.004, 0.001, Matte);

			for (const double Along : {0.15, 0.39})
			{
				Model.Drum(FVector(0.0, 0.0, Along), FVector::ZAxisVector, Outside + 0.005, 0.03, 0.002, Trim);
				Model.Rod(FVector(0.0, Outside, Along), FVector(0.0, Outside + 0.03, Along), 0.006, Trim);
			}

			// The breech's cap on its bolts, and the union of the hose.
			Model.Drum(FVector(0.0, 0.0, -0.006), FVector::ZAxisVector, Outside + 0.016, 0.014, 0.002, Trim);

			for (int32 Bolt = 0; Bolt < 6; ++Bolt)
			{
				const double Turn = UE_DOUBLE_TWO_PI * Bolt / 6.0;
				Model.Drum(FVector((Outside + 0.008) * FMath::Cos(Turn), (Outside + 0.008) * FMath::Sin(Turn), -0.015), FVector::ZAxisVector, 0.0055, 0.006, 0.001, Trim);
			}

			Model.Drum(FVector(0.0, 0.0, -0.026), FVector::ZAxisVector, 0.019, 0.03, 0.002, Trim);
			return Model;
		}

		/**
		 * The tubes across the truss's lower chords, a half coupler round each chord at either end of both.
		 */
		void AddMount(FPlanModel& Model)
		{
			const VenueLayout::FTrussSection Section = VenueLayout::TrussSection(VenueLayout::ETrussSection::Standard);
			const double Under = -(Section.ChordRadius + 0.012 + 0.0245);
			const double Chord = Section.Depth / 2.0;

			for (const double Side : {-1.0, 1.0})
			{
				const double X = Side * PlateOffset;
				Model.Rod(FVector(X, Under, -Chord - 0.05), FVector(X, Under, Chord + 0.05), 0.0245, Trim);

				for (const double Along : {-1.0, 1.0})
				{
					const FVector Jaw(X, 0.0, Along * Chord);
					Model.Ring(Jaw, FVector::XAxisVector, Section.ChordRadius + 0.007, 0.0085, Trim);
					Model.Block(FVector(X, Under + 0.026, Along * Chord), FVector(0.044, 0.012, 0.05), 0.003, Trim);
					// The wing bolt that closes the jaw on the chord's outer side.
					Model.Rod(Jaw + FVector(0.0, -0.02, Along * 0.04), Jaw + FVector(0.0, -0.02, Along * 0.085), 0.005, Trim);
					Model.Block(Jaw + FVector(0.0, -0.02, Along * 0.088), FVector(0.034, 0.012, 0.004), 0.0015, Trim);
				}
			}
		}

		/**
		 * The open frame under the tubes: two side plates cut out in the middle, the bars between them, and a hand
		 * wheel on each pivot.
		 */
		void AddFrame(FPlanModel& Model)
		{
			for (const double Side : {-1.0, 1.0})
			{
				const double X = Side * PlateOffset;

				for (const double Along : {-0.15, 0.15})
				{
					Model.Block(FVector(X, -0.26, Along), FVector(0.008, 0.34, 0.045), 0.002, Body);
				}

				for (const double Up : {-0.11, -0.41})
				{
					Model.Block(FVector(X, Up, 0.0), FVector(0.008, 0.045, 0.345), 0.002, Body);
				}

				Model.Block(FVector(X, -DropUnderChord, 0.0), FVector(0.01, 0.06, 0.3), 0.003, Body);
				Model.Drum(FVector(X + 0.018 * Side, -DropUnderChord, 0.0), FVector::XAxisVector, 0.03, 0.024, 0.006, Matte);
				Model.Drum(FVector(X + 0.032 * Side, -DropUnderChord, 0.0), FVector::XAxisVector, 0.01, 0.006, 0.0015, Trim);
			}

			for (const FVector2D& Bar : {FVector2D(-0.11, -0.15), FVector2D(-0.41, -0.15), FVector2D(-0.41, 0.15)})
			{
				Model.Rod(FVector(-PlateOffset, Bar.X, Bar.Y), FVector(PlateOffset, Bar.X, Bar.Y), 0.01, Body);
			}

			// The cradle the barrels' bands are bolted to.
			Model.Rod(FVector(-PlateOffset, -DropUnderChord + 0.075, 0.0), FVector(PlateOffset, -DropUnderChord + 0.075, 0.0), 0.012, Trim);
		}

		/**
		 * The tank with its straps, gauge and filler, and the quick valve that lets it out into both hoses.
		 */
		void AddTank(FPlanModel& Model)
		{
			const FVector2D Shell[] = {{0.0, -0.15}, {0.03, -0.147}, {0.052, -0.132}, {0.06, -0.11}, {0.06, 0.11}, {0.052, 0.132}, {0.03, 0.147}, {0.0, 0.15}};
			Model.Turned(Tank, FVector::XAxisVector, Shell, Body);

			for (const double Side : {-1.0, 1.0})
			{
				Model.Drum(Tank + FVector(0.085 * Side, 0.0, 0.0), FVector::XAxisVector, 0.0625, 0.018, 0.001, Trim);
				Model.Rod(Tank + FVector(0.085 * Side, 0.06, 0.0), FVector(0.085 * Side, -0.11, -0.13), 0.006, Trim);
			}

			Model.Drum(Tank + FVector(-0.04, 0.02, -0.075), FVector::ZAxisVector, 0.02, 0.018, 0.002, Trim);
			Model.Drum(Tank + FVector(-0.04, 0.02, -0.085), FVector::ZAxisVector, 0.0175, 0.004, 0.001, Glass);
			Model.Drum(Tank + FVector(0.05, 0.02, -0.07), FVector::ZAxisVector, 0.008, 0.03, 0.002, Trim);
			Model.Block(Tank + FVector(0.0, -0.085, -0.01), FVector(0.075, 0.06, 0.06), 0.006, Trim);
			Model.Block(Tank + FVector(0.0, -0.085, -0.065), FVector(0.04, 0.04, 0.055), 0.004, Matte);
		}

		/**
		 * The hoses to the breeches, the lead for power and data up to the truss and along it, and the safety wire
		 * round a chord.
		 */
		void AddLines(FPlanModel& Model)
		{
			for (const double Side : {-1.0, 1.0})
			{
				const FBarrel Placed = BarrelOf(Side);
				const FVector Breech = Placed.Muzzle - (BarrelLength + 0.04) * Placed.Aim;
				const FVector Hose[] = {Tank + FVector(0.036 * Side, -0.085, -0.01), Tank + FVector(0.09 * Side, -0.1, -0.06), Breech + FVector(0.03 * Side, 0.03, -0.07), Breech - 0.03 * Placed.Aim, Breech};
				Model.Cable(Hose, 0.0125, Matte);
			}

			const FVector Lead[] = {Tank + FVector(0.0, -0.08, -0.092), Tank + FVector(0.06, -0.02, -0.12), FVector(0.12, -0.06, -0.31), FVector(0.24, -0.04, -0.322), FVector(0.6, -0.043, -0.322)};
			Model.Cable(Lead, 0.006, Matte);
			const FVector Wire[] = {FVector(-PlateOffset + 0.01, -0.12, 0.12), FVector(-0.13, -0.05, 0.27), FVector(-0.1, 0.045, 0.3), FVector(-0.07, 0.03, 0.24), FVector(-0.09, -0.06, 0.2), FVector(-PlateOffset + 0.01, -0.13, 0.13)};
			Model.Cable(Wire, 0.002, Trim);
			Model.Ring(FVector(-PlateOffset + 0.012, -0.125, 0.125), FVector::XAxisVector, 0.012, 0.003, Trim);
		}
	}

	FPlanModel Cannon()
	{
		FPlanModel Model = FPlanModel::ForProp();
		AddMount(Model);
		AddFrame(Model);
		AddTank(Model);
		AddLines(Model);

		for (const double Side : {-1.0, 1.0})
		{
			const FBarrel Placed = BarrelOf(Side);
			const FQuat Turned = FQuat::FindBetweenNormals(FVector::ZAxisVector, Placed.Aim);
			Model.Append(Barrel(), FTransform(Turned, Placed.Muzzle - BarrelLength * Placed.Aim));
		}

		return Model;
	}
}
