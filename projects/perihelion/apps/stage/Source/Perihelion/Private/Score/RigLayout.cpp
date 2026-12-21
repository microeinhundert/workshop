#include "RigLayout.h"

#include "Algo/Find.h"

#include "StageSpace.h"
#include "VenueLayout.h"

namespace Perihelion::RigLayout
{
	namespace
	{
		/** The flown battens' distances from the centre line on the even and the odd banks, metres. */
		constexpr double EvenBankOffsets[] = {5.0, 15.0, 25.0};
		constexpr double OddBankOffsets[] = {10.0, 20.0};

		/** The front bank's distance from the LED wall's line and the spacing of the banks toward the hall, metres. */
		constexpr double FrontBankZ = 8.0;
		constexpr double BankSpacing = 18.0;

		/** A carrier's centre at rest: a rail's or flown batten's in the plot, the plan's origin for a fixed one. */
		FVector RestPosition(const ECarrier Carrier, const int32 Index)
		{
			switch (Carrier)
			{
				case ECarrier::Fixed:
					return FVector::ZeroVector;
				case ECarrier::Rail:
					return Rails()[Index].Position;
				case ECarrier::FlownBatten:
					return FlownBattens()[Index].Position;
			}

			checkNoEntry();
			return FVector::ZeroVector;
		}

		bool IsOnFlameUnit(const double X)
		{
			for (const double Offset : FlameUnitOffsets)
			{
				if (FMath::Abs(Offset - FMath::Abs(X)) < 0.8)
				{
					return true;
				}
			}

			return false;
		}

		TStaticArray<FRail, RailCount> MakeRails()
		{
			TStaticArray<FRail, RailCount> Rails;

			for (int32 Index = 0; Index < RailCount; ++Index)
			{
				const int32 Step = Index - 3;
				Rails[Index] = FRail{Index, FVector(Step * 10.0, 17.6, 2.4 - FMath::Abs(Step) * 1.75)};
			}

			return Rails;
		}

		TStaticArray<FFlownBatten, FlownBattenCount> MakeFlownBattens()
		{
			TStaticArray<FFlownBatten, FlownBattenCount> Battens;
			int32 Next = 0;

			for (int32 Bank = 0; Bank < FlownBankCount; ++Bank)
			{
				const TConstArrayView<double> Offsets = Bank % 2 == 1 ? MakeArrayView(OddBankOffsets) : MakeArrayView(EvenBankOffsets);

				for (const double Offset : Offsets)
				{
					for (const int32 Side : {-1, 1})
					{
						Battens[Next] = FFlownBatten{Next, Bank, Side, Offset, FVector(Side * Offset, 16.0, FrontBankZ + Bank * BankSpacing)};
						++Next;
					}
				}
			}

			check(Next == FlownBattenCount);

			return Battens;
		}

		TStaticArray<FGapColumn, Backdrop::GapCount> MakeGapColumns()
		{
			TStaticArray<FGapColumn, Backdrop::GapCount> Columns;
			int32 Next = 0;

			for (const int32 Side : {-1, 1})
			{
				for (int32 Step = 0; Step < Backdrop::WingsPerSide; ++Step)
				{
					// From the audience's left: the left side's gaps from the outermost in, the right side's from the innermost out.
					const int32 Out = Side < 0 ? Backdrop::WingsPerSide - 1 - Step : Step;
					const int32 Places = Backdrop::ColumnPlaces(Out);
					const double Span = (Places - 1) * Backdrop::HeadPitch + Backdrop::PlaceHeight;
					const double FirstPivot = VenueLayout::ScreenCentreHeight - Span / 2.0 + Personalities::Profile.FrontReach;

					FGapColumn& Column = Columns[Next];
					Column.Index = Next;
					Column.Side = Side;
					Column.Out = Out;
					Column.Places = Places;
					Column.FirstPlace = FVector(Side * Backdrop::GapOffset(Out), FirstPivot, Backdrop::WingZ(Out));

					for (int32 Projector = 0; Projector < Backdrop::ColumnProjectors; ++Projector)
					{
						Column.ProjectorPlaces[Projector] = Backdrop::ProjectorPlace(Out, Projector);
					}

					++Next;
				}
			}

			return Columns;
		}

		TStaticArray<FLaserProjector, LaserProjectorCount> MakeLaserProjectors(const TConstArrayView<FGapColumn> Columns)
		{
			// Each stage pair's right projector, by its housing's centre.
			const FVector Housings[] = {FVector(8.4, 4.7, 1.8), FVector(21.9, 9.75, 1.0), FVector(13.9, 19.61, -8.0)};
			TStaticArray<FLaserProjector, LaserProjectorCount> Projectors;
			int32 Next = 0;
			int32 FirstBeam = 0;

			const auto Add = [&Projectors, &Next, &FirstBeam](const ELaserBank Bank, const int32 Side, const TOptional<int32> Gap, const FVector& Housing) {
				const int32 Beams = LaserBankBeams[static_cast<int32>(Bank)];
				Projectors[Next] = FLaserProjector{.Index = Next, .Bank = Bank, .Side = Side, .Gap = Gap, .Aperture = Housing + FVector(0.0, 0.0, LaserApertureDepth), .Beams = Beams, .FirstBeam = FirstBeam};
				FirstBeam += Beams;
				++Next;
			};

			for (const ELaserBank Bank : {ELaserBank::Low, ELaserBank::Wing, ELaserBank::Upper})
			{
				const FVector& Housing = Housings[static_cast<int32>(Bank)];

				for (const int32 Side : {-1, 1})
				{
					Add(Bank, Side, {}, FVector(Side * Housing.X, Housing.Y, Housing.Z));
				}
			}

			// Each column's two take their places with their housings' centres on the places' pivots.
			for (const FGapColumn& Column : Columns)
			{
				for (const int32 Place : Column.ProjectorPlaces)
				{
					Add(ELaserBank::Gaps, Column.Side, Column.Index, Column.PlaceAt(Place));
				}
			}

			check(Next == LaserProjectorCount && FirstBeam == LaserBeamCount);

			return Projectors;
		}

		TStaticArray<FRigFixture, FixtureCount> MakeFixtures(const TConstArrayView<FRail> Rails, const TConstArrayView<FFlownBatten> Battens, const TConstArrayView<FGapColumn> Columns)
		{
			TStaticArray<FRigFixture, FixtureCount> Fixtures;
			int32 Next = 0;

			const auto Add = [&Fixtures, &Next](const EFixtureGroup Group, const double Cell, const FVector& Position, const FVector& CarrierPosition, const EMounting Mounting, const ECarrier Carrier, const int32 CarrierIndex) {
				Fixtures[Next++] = FRigFixture{Group, Cell, Position, CarrierPosition + Position, Mounting, Carrier, CarrierIndex};
			};

			for (int32 Cell = -32; Cell <= 32; ++Cell)
			{
				if (!IsOnFlameUnit(Cell * 1.2))
				{
					Add(EFixtureGroup::Apron, Cell, FVector(Cell * 1.2, 2.025, 5.0), FVector::ZeroVector, EMounting::Upright, ECarrier::Fixed, 0);
				}
			}

			for (int32 Cell = -32; Cell <= 32; ++Cell)
			{
				Add(EFixtureGroup::RearTruss, Cell, FVector(Cell * 1.2, 18.19, -8.0), FVector::ZeroVector, EMounting::Hung, ECarrier::Fixed, 0);
			}

			for (const FRail& Rail : Rails)
			{
				for (int32 Cell = -3; Cell <= 3; ++Cell)
				{
					Add(EFixtureGroup::Rails, Cell, FVector(Cell * 1.29, -HangDrop, 0.0), Rail.Position, EMounting::Hung, ECarrier::Rail, Rail.Index);
				}
			}

			for (const int32 Side : {-1, 1})
			{
				for (int32 Cell = 0; Cell < 13; ++Cell)
				{
					Add(EFixtureGroup::Ladders, Cell, FVector(Side * LadderX, 2.4 + Backdrop::HeadPitch * Cell, LadderZ), FVector::ZeroVector, EMounting::Hung, ECarrier::Fixed, 0);
				}
			}

			for (int32 Cell = -14; Cell <= 14; ++Cell)
			{
				Add(EFixtureGroup::BackRow, Cell, FVector(Cell * 1.16, 3.285, -14.53), FVector::ZeroVector, EMounting::Upright, ECarrier::Fixed, 0);
			}

			for (const FFlownBatten& Batten : Battens)
			{
				for (double Cell = -3.5; Cell <= 3.5; Cell += 1.0)
				{
					const EFixtureGroup Group = static_cast<EFixtureGroup>(static_cast<int32>(EFixtureGroup::FlownFront) + Batten.Bank);
					Add(Group, Cell, FVector(Cell * 1.09, -HangDrop, 0.0), Batten.Position, EMounting::Hung, ECarrier::FlownBatten, Batten.Index);
				}
			}

			for (const FGapColumn& Column : Columns)
			{
				for (int32 Place = 0; Place < Column.Places; ++Place)
				{
					if (!Algo::Find(Column.ProjectorPlaces, Place))
					{
						Add(EFixtureGroup::GapColumns, Place, Column.PlaceAt(Place), FVector::ZeroVector, EMounting::Hung, ECarrier::Fixed, 0);
					}
				}
			}

			check(Next == FixtureCount);

			return Fixtures;
		}
	}

	TConstArrayView<FRigFixture> Fixtures()
	{
		static const TStaticArray<FRigFixture, FixtureCount> Fixtures = MakeFixtures(Rails(), FlownBattens(), GapColumns());

		return MakeArrayView(Fixtures.GetData(), Fixtures.Num());
	}

	TConstArrayView<FRail> Rails()
	{
		static const TStaticArray<FRail, RailCount> Rails = MakeRails();

		return MakeArrayView(Rails.GetData(), Rails.Num());
	}

	TConstArrayView<FFlownBatten> FlownBattens()
	{
		static const TStaticArray<FFlownBatten, FlownBattenCount> Battens = MakeFlownBattens();

		return MakeArrayView(Battens.GetData(), Battens.Num());
	}

	TConstArrayView<FLaserProjector> LaserProjectors()
	{
		static const TStaticArray<FLaserProjector, LaserProjectorCount> Projectors = MakeLaserProjectors(GapColumns());

		return MakeArrayView(Projectors.GetData(), Projectors.Num());
	}

	TConstArrayView<FGapColumn> GapColumns()
	{
		static const TStaticArray<FGapColumn, Backdrop::GapCount> Columns = MakeGapColumns();

		return MakeArrayView(Columns.GetData(), Columns.Num());
	}

	TOptional<int32> FlownBank(const EFixtureGroup Group)
	{
		const int32 Bank = static_cast<int32>(Group) - static_cast<int32>(EFixtureGroup::FlownFront);

		return Bank >= 0 && Bank < FlownBankCount ? TOptional<int32>(Bank) : TOptional<int32>();
	}

	FTrussState RestState(const ECarrier Carrier, const int32 Index)
	{
		return {.Height = RestPosition(Carrier, Index).Y};
	}

	FTransform CarrierTransform(const ECarrier Carrier, const int32 Index, const FTrussState& State)
	{
		if (Carrier == ECarrier::Fixed)
		{
			return FTransform::Identity;
		}

		const FVector Rest = RestPosition(Carrier, Index);

		return FTransform(StageSpace::PlanTurn(FVector::ZAxisVector, State.Tilt), FVector(Rest.X, State.Height, Rest.Z));
	}
}
