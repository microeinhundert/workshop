#include "RigLayout.h"

#include "Algo/Find.h"

#include "StageSpace.h"
#include "VenueLayout.h"

FVector Perihelion::FLaserProjector::Aperture() const
{
	return Housing + Mount.RotateVector(FVector(0.0, 0.0, RigLayout::LaserApertureDepth));
}

namespace Perihelion::RigLayout
{
	namespace
	{
		/**
		 * The flown battens' distances from the centre line on banks 0 and 2, metres, either side.
		 */
		constexpr double EvenBankOffsets[] = {5.0, 15.0, 25.0};

		/**
		 * The flown battens' distances from the centre line on banks 1 and 3, metres, either side.
		 */
		constexpr double OddBankOffsets[] = {10.0, 20.0};

		/**
		 * The depth the front bank hangs at.
		 */
		constexpr double FrontBankZ = 8.0;

		/**
		 * The distance from one bank to the next toward the back of the hall, metres.
		 */
		constexpr double BankSpacing = 18.0;

		/**
		 * Where a bank's mounts turn its projectors.
		 */
		struct FLaserAim
		{
			/**
			 * The bearing of the right side's off the line toward the audience,
			 * degrees, negative toward the centre line; the left side's mirrors it.
			 */
			double Bearing = 0.0;

			/**
			 * The elevation, degrees, positive up.
			 */
			double Elevation = 0.0;
		};

		/**
		 * Each bank's aim, chosen so that every look of the score lies within the 50° scan field: the low pair looks up
		 * from the stage's front and still reaches level, the wing pair looks in across the audience, the upper pair
		 * down over it, and the gap columns' look straight out from the backdrop.
		 */
		constexpr FLaserAim LaserAims[] = {
			{.Bearing = -6.0, .Elevation = 10.0},
			{.Bearing = -14.0, .Elevation = 2.0},
			{.Bearing = -8.0, .Elevation = -8.0},
			{.Bearing = -6.0, .Elevation = 4.0},
		};

		static_assert(UE_ARRAY_COUNT(LaserAims) == LaserBankCount, "Every bank has its aim.");

		/**
		 * A carrier's centre at rest: a rail's or flown batten's in the plot, the plan's origin for a fixed one.
		 */
		FVector RestPosition(const FCarrier& Carrier)
		{
			switch (Carrier.Kind)
			{
				case ECarrierKind::Fixed:
					return FVector::ZeroVector;
				case ECarrierKind::Rail:
					return Rails()[Carrier.Index].Position;
				case ECarrierKind::FlownBatten:
					return FlownBattens()[Carrier.Index].Position;
			}

			checkNoEntry();
			return FVector::ZeroVector;
		}

		/**
		 * Whether a head this far across the apron would stand on a flame unit: within 80 cm of one's middle.
		 */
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

		/**
		 * The rails, 10 m apart, in a chevron whose middle one stands furthest downstage.
		 */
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

		/**
		 * The flown battens, bank by bank, each bank from the centre line out and its left one before its right one.
		 */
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

		/**
		 * The gap columns, from the audience's left, each with its places centred on its screens' height.
		 */
		TStaticArray<FGapColumn, Backdrop::GapCount> MakeGapColumns()
		{
			TStaticArray<FGapColumn, Backdrop::GapCount> Columns;
			int32 Next = 0;

			for (const int32 Side : {-1, 1})
			{
				for (int32 Step = 0; Step < Backdrop::WingsPerSide; ++Step)
				{
					// From the audience's left: the left side's gaps from the
					// outermost in, the right side's from the innermost out.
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

		/**
		 * The laser projectors: the three pairs of the stage, left before right, then two in every gap column.
		 */
		TStaticArray<FLaserProjector, LaserProjectorCount> MakeLaserProjectors(const TConstArrayView<FGapColumn> Columns)
		{
			// Each stage pair's right projector, by its housing's centre.
			const FVector Housings[] = {FVector(8.4, 4.7, 1.8), FVector(21.9, 9.75, 1.0), FVector(15.0, 19.9, 1.6)};
			TStaticArray<FLaserProjector, LaserProjectorCount> Projectors;
			int32 Next = 0;

			/**
			 * Puts the next projector in its place, turned on its mount as its bank is, mirrored on the left.
			 */
			const auto Add = [&Projectors, &Next](const ELaserBank Bank, const int32 Side, const TOptional<int32> Gap, const FVector& Housing) {
				const FLaserAim& Aim = LaserAims[static_cast<int32>(Bank)];
				const FQuat Mount = StageSpace::PlanTurn(FVector::YAxisVector, Side * Aim.Bearing) * StageSpace::PlanTurn(FVector::XAxisVector, -Aim.Elevation);
				Projectors[Next] = FLaserProjector{.Index = Next, .Bank = Bank, .Side = Side, .Gap = Gap, .Housing = Housing, .Mounting = Bank == ELaserBank::Upper ? EMounting::Hung : EMounting::Upright, .Mount = Mount};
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

			check(Next == LaserProjectorCount);

			return Projectors;
		}

		/**
		 * The rails and the flown battens as carriers, each in its list's order.
		 */
		TStaticArray<FCarrier, MovingCarrierCount> MakeMovingCarriers()
		{
			TStaticArray<FCarrier, MovingCarrierCount> Carriers;
			int32 Next = 0;

			for (const FRail& Rail : Rails())
			{
				Carriers[Next++] = FCarrier{ECarrierKind::Rail, Rail.Index};
			}

			for (const FFlownBatten& Batten : FlownBattens())
			{
				Carriers[Next++] = FCarrier{ECarrierKind::FlownBatten, Batten.Index};
			}

			return Carriers;
		}

		/**
		 * The moving heads, group by group: a head's place here is its id.
		 */
		TStaticArray<FRigFixture, FixtureCount> MakeFixtures(const TConstArrayView<FRail> Rails, const TConstArrayView<FFlownBatten> Battens, const TConstArrayView<FGapColumn> Columns)
		{
			TStaticArray<FRigFixture, FixtureCount> Fixtures;
			int32 Next = 0;

			/**
			 * Hangs or stands the next head at a position in its carrier's frame.
			 */
			const auto Add = [&Fixtures, &Next](const EFixtureGroup Group, const double Cell, const FVector& Position, const EMounting Mounting, const FCarrier& Carrier = FCarrier()) {
				Fixtures[Next++] = FRigFixture{Group, Cell, Position, RestPosition(Carrier) + Position, Mounting, Carrier};
			};

			for (int32 Cell = -32; Cell <= 32; ++Cell)
			{
				if (!IsOnFlameUnit(Cell * 1.2))
				{
					Add(EFixtureGroup::Apron, Cell, FVector(Cell * 1.2, 2.025, 5.0), EMounting::Upright);
				}
			}

			for (int32 Cell = -32; Cell <= 32; ++Cell)
			{
				Add(EFixtureGroup::RearTruss, Cell, FVector(Cell * 1.2, 18.19, -8.0), EMounting::Hung);
			}

			for (const FRail& Rail : Rails)
			{
				for (int32 Cell = -3; Cell <= 3; ++Cell)
				{
					Add(EFixtureGroup::Rails, Cell, FVector(Cell * 1.29, -HangDrop, 0.0), EMounting::Hung, FCarrier{ECarrierKind::Rail, Rail.Index});
				}
			}

			for (const int32 Side : {-1, 1})
			{
				for (int32 Cell = 0; Cell < 13; ++Cell)
				{
					Add(EFixtureGroup::Ladders, Cell, FVector(Side * LadderX, 2.4 + Backdrop::HeadPitch * Cell, LadderZ), EMounting::Hung);
				}
			}

			for (int32 Cell = -14; Cell <= 14; ++Cell)
			{
				Add(EFixtureGroup::BackRow, Cell, FVector(Cell * 1.16, 3.285, -14.53), EMounting::Upright);
			}

			for (const FFlownBatten& Batten : Battens)
			{
				for (int32 Head = 0; Head < 8; ++Head)
				{
					const double Cell = Head - 3.5;
					const EFixtureGroup Group = static_cast<EFixtureGroup>(static_cast<int32>(EFixtureGroup::FlownFront) + Batten.Bank);
					Add(Group, Cell, FVector(Cell * 1.09, -HangDrop, 0.0), EMounting::Hung, FCarrier{ECarrierKind::FlownBatten, Batten.Index});
				}
			}

			for (const FGapColumn& Column : Columns)
			{
				for (int32 Place = 0; Place < Column.Places; ++Place)
				{
					if (!Algo::Find(Column.ProjectorPlaces, Place))
					{
						Add(EFixtureGroup::GapColumns, Place, Column.PlaceAt(Place), EMounting::Hung);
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

	TConstArrayView<FCarrier> MovingCarriers()
	{
		static const TStaticArray<FCarrier, MovingCarrierCount> Carriers = MakeMovingCarriers();

		return MakeArrayView(Carriers.GetData(), Carriers.Num());
	}

	FTrussState RestState(const FCarrier& Carrier)
	{
		return {.Height = RestPosition(Carrier).Y};
	}

	FTrussState CarrierState(const FShowFrame& Frame, const FCarrier& Carrier)
	{
		const FTrussState* const Hung = EntryFor(Carrier, Frame.Rails, Frame.Flown);

		return Hung ? *Hung : RestState(Carrier);
	}

	FTransform CarrierTransform(const FCarrier& Carrier, const FTrussState& State)
	{
		if (Carrier.Kind == ECarrierKind::Fixed)
		{
			return FTransform::Identity;
		}

		const FVector Rest = RestPosition(Carrier);

		return FTransform(StageSpace::PlanTurn(FVector::ZAxisVector, State.Tilt), FVector(Rest.X, State.Height, Rest.Z));
	}

	FTransform CarrierTransform(const FShowFrame& Frame, const FCarrier& Carrier)
	{
		return CarrierTransform(Carrier, CarrierState(Frame, Carrier));
	}

	FVector PlanPositionOf(const FRigFixture& Fixture, const FTrussState& Carrier)
	{
		return CarrierTransform(Fixture.Carrier, Carrier).TransformPosition(Fixture.Position);
	}
}
