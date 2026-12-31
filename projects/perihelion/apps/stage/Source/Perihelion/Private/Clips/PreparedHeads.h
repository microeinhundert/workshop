#pragma once

#include "Containers/Array.h"
#include "Containers/ArrayView.h"
#include "Containers/StaticArray.h"
#include "Templates/SharedPointer.h"

#include "PerihelionFixture.h"
#include "ShowFrame.h"
#include "Stage/HeldHead.h"

namespace Perihelion
{
	class FPreparedHeads;

	/**
	 * What one entry of a Clip or a Look does to the heads it picks.
	 */
	struct FHeadEntry
	{
		/**
		 * The entry as the desk would take it. Where it sends its heads to a
		 * stored position, only which heads it names and picks is read of it.
		 */
		FPerihelionFixture Asked;

		/**
		 * The stored position it sends them to; null where it sets channels.
		 */
		TSharedPtr<const FPreparedHeads> Position;
	};

	/**
	 * What some entries set on the heads of the rig, one after the other, made ready
	 * once: which place each head has in each entry, and with that its own value,
	 * phaser and swing. The Clips that play one Look share it, and nothing changes it.
	 */
	class FPreparedHeads
	{
	public:
		/**
		 * What these entries set, each naming heads of the rig and picking one at least.
		 */
		explicit FPreparedHeads(TConstArrayView<FHeadEntry> Entries);

		/**
		 * What they set on a head, by its place in the rig; null where they leave it alone.
		 */
		const FHeldHead* Find(int32 Id) const;

		/**
		 * The heads they set something on, by their places in the rig.
		 */
		TConstArrayView<int32> Ids() const;

	private:
		/**
		 * Where each head of the rig stands in the two lists below; none for one that is left alone.
		 */
		TStaticArray<int16, FixtureCount> Places;

		/**
		 * The heads that something is set on, in the order the entries came to them.
		 */
		TArray<int32> Named;

		/**
		 * What is set on each of them.
		 */
		TArray<FHeldHead> Held;
	};
}
