#pragma once

#include "Templates/SharedPointer.h"

#include "Clips/PreparedUnits.h"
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
	 * What some entries set on the heads of the rig, one after the other, made ready once: which
	 * place each head has in each entry, and with that its own value, phaser and swing.
	 */
	class FPreparedHeads : public TPreparedUnits<FHeldHead, FixtureCount>
	{
	public:
		/**
		 * What these entries set, each naming heads of the rig and picking one at least.
		 */
		explicit FPreparedHeads(TConstArrayView<FHeadEntry> Entries);
	};
}
