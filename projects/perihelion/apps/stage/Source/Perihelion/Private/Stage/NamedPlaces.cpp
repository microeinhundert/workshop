#include "Stage/NamedPlaces.h"

#include "PixelLines.h"
#include "RigLayout.h"
#include "ShowFrame.h"
#include "Stage/RigOrder.h"
#include "StrobeField.h"

namespace Perihelion::NamedPlaces
{
	namespace
	{
		/**
		 * One head or projector by itself, which stands first in a line of its own; none past the rig's.
		 */
		TArray<FRigPlace> Alone(const int32 Id, const int32 Count)
		{
			return Id >= 0 && Id < Count ? TArray<FRigPlace>{{.Id = Id}} : TArray<FRigPlace>();
		}
	}

	TArray<FRigPlace> HeadsOf(const FPerihelionFixture& Entry)
	{
		if (Entry.Id)
		{
			return Alone(*Entry.Id, FixtureCount);
		}

		if (!Entry.Group || static_cast<int32>(*Entry.Group) >= FixtureGroupCount)
		{
			return {};
		}

		const TConstArrayView<FRigPlace> Row = RigOrder::HeadsOf(static_cast<EFixtureGroup>(*Entry.Group));

		if (!Entry.Index)
		{
			return TArray<FRigPlace>(Row);
		}

		return Row.IsValidIndex(*Entry.Index) ? Alone(Row[*Entry.Index].Id, FixtureCount) : TArray<FRigPlace>();
	}

	TArray<FRigPlace> ProjectorsOf(const FPerihelionLaser& Entry)
	{
		if (!Entry.Bank && !Entry.Gap)
		{
			return Alone(Entry.Index, LaserProjectorCount);
		}

		// A gap by itself names projectors of the gap columns' bank.
		const TConstArrayView<FRigPlace> Bank = RigOrder::ProjectorsOf(Entry.Bank ? static_cast<ELaserBank>(*Entry.Bank) : ELaserBank::Gaps);

		return TArray<FRigPlace>(Bank).FilterByPredicate([&Entry](const FRigPlace& Projector) {
			return !Entry.Gap || RigLayout::LaserProjectors()[Projector.Id].Gap == Entry.Gap;
		});
	}

	TArray<int32> StrobesOf(const FPerihelionStrobe& Entry)
	{
		TArray<int32> Strobes;

		for (int32 Strobe = 0; Strobe < StrobeCount; ++Strobe)
		{
			if ((!Entry.Index || *Entry.Index == Strobe) && (!Entry.Row || *Entry.Row == StrobeField::RowOf(Strobe)) && (!Entry.Column || *Entry.Column == StrobeField::ColumnOf(Strobe)))
			{
				Strobes.Add(Strobe);
			}
		}

		return Strobes;
	}

	TArray<int32> TubesOf(const FPerihelionPixelLine& Entry)
	{
		TArray<int32> Tubes;

		for (int32 Place = 0; Place < PixelTubeCount; ++Place)
		{
			const double Middle = Place % PixelTubesPerLine + 0.5;

			if ((!Entry.Line || *Entry.Line == Place / PixelTubesPerLine) && Middle >= Entry.From.Get(0.0) && Middle <= Entry.To.Get(PixelLines::LineLength))
			{
				Tubes.Add(Place);
			}
		}

		return Tubes;
	}
}
