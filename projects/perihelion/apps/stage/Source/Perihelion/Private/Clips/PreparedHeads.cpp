#include "Clips/PreparedHeads.h"

#include "Stage/NamedPlaces.h"
#include "Stage/Selections.h"

namespace Perihelion
{
	namespace
	{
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

	FPreparedHeads::FPreparedHeads(const TConstArrayView<FHeadEntry> Entries)
	{
		for (const FHeadEntry& Entry : Entries)
		{
			const FPerihelionSelection Selection = Entry.Position ? PickingOf(Entry.Asked.Selection) : Entry.Asked.Selection;
			TArray<FSelectedPlace> Picked = Selections::Of(NamedPlaces::HeadsOf(Entry.Asked), Selection);
			const TArray<int32> Ids = TakeApart(Picked);

			if (!Entry.Position)
			{
				FHeldHead::Hold(Written(), Entry.Asked.Parameters, Selection, Picked);

				continue;
			}

			for (int32 Pick = 0; Pick < Picked.Num(); ++Pick)
			{
				if (const FHeldHead* const There = Entry.Position->Find(Ids[Pick]))
				{
					Written()[Picked[Pick].Id].PointLike(*There);
				}
			}
		}
	}
}
