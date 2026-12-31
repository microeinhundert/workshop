#include "Clips/PreparedHeads.h"

#include "Stage/NamedPlaces.h"
#include "Stage/Selections.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The place of a head that is left alone.
		 */
		constexpr int16 LeftAlone = -1;

		/**
		 * What of a selection says which heads go to a stored position. The rest would
		 * change their places in it, and those are the position's own (**position-picks**).
		 */
		FPerihelionSelection PickingOf(const FPerihelionSelection& Selection)
		{
			FPerihelionSelection Picking;
			Picking.Order = Selection.Order;
			Picking.Every = Selection.Every;
			Picking.Offset = Selection.Offset;

			return Picking;
		}
	}

	FPreparedHeads::FPreparedHeads(const TConstArrayView<FHeadEntry> Entries) : Places(InPlace, LeftAlone)
	{
		for (const FHeadEntry& Entry : Entries)
		{
			const FPerihelionSelection Selection = Entry.Position ? PickingOf(Entry.Asked.Selection) : Entry.Asked.Selection;
			TArray<FSelectedPlace> Picked = Selections::Of(NamedPlaces::HeadsOf(Entry.Asked), Selection);

			for (FSelectedPlace& Pick : Picked)
			{
				const int32 Id = Pick.Id;

				if (Places[Id] == LeftAlone)
				{
					Places[Id] = static_cast<int16>(Named.Add(Id));
					Held.AddDefaulted();
				}

				// The list has only the heads that are set, so a pick is by its place there.
				Pick.Id = Places[Id];
			}

			if (!Entry.Position)
			{
				FHeldHead::Hold(Held, Entry.Asked.Parameters, Selection, Picked);

				continue;
			}

			for (const FSelectedPlace& Pick : Picked)
			{
				if (const FHeldHead* const There = Entry.Position->Find(Named[Pick.Id]))
				{
					Held[Pick.Id].PointLike(*There);
				}
			}
		}
	}

	const FHeldHead* FPreparedHeads::Find(const int32 Id) const
	{
		return Places[Id] == LeftAlone ? nullptr : &Held[Places[Id]];
	}

	TConstArrayView<int32> FPreparedHeads::Ids() const
	{
		return Named;
	}
}
