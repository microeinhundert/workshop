#pragma once

#include "Containers/Array.h"
#include "Containers/ArrayView.h"
#include "Containers/Map.h"
#include "Containers/StaticArray.h"

#include "Stage/SelectedPlace.h"

namespace Perihelion
{
	/**
	 * What the entries of a Clip or a Look set on the units of one part of the rig, made ready once. The Clips that
	 * play one Look share it, and nothing changes it. Units that every entry sets alike may share what is set on them.
	 */
	template <typename HeldType, int32 Count> class TPreparedUnits
	{
	public:
		/**
		 * What is set on a unit, by its place in the rig; null where it is left alone.
		 */
		const HeldType* Find(const int32 Id) const
		{
			return Places[Id] == LeftAlone ? nullptr : &Held[Places[Id]];
		}

		/**
		 * The units that something is set on, by their places in the rig.
		 */
		TConstArrayView<int32> Ids() const
		{
			return Named;
		}

	protected:
		/**
		 * Nothing yet.
		 */
		TPreparedUnits() : Places(InPlace, LeftAlone)
		{
		}

		/**
		 * Gives each unit that a selection picked something of its own, and has each pick name that by its place in
		 * `Written`. It returns the units themselves, in the order of the picks.
		 */
		TArray<int32> TakeApart(const TArrayView<FSelectedPlace> Picked)
		{
			TArray<int32> Ids;
			Ids.Reserve(Picked.Num());

			for (FSelectedPlace& Pick : Picked)
			{
				const int32 Id = Ids.Add_GetRef(Pick.Id);

				if (Places[Id] == LeftAlone)
				{
					Named.Add(Id);
					Places[Id] = static_cast<int16>(Held.AddDefaulted());
				}

				Pick.Id = Places[Id];
			}

			return Ids;
		}

		/**
		 * Parts some units from all others, those that shared what is set on them
		 * with each other still doing so, and returns what is set on them, to be written.
		 */
		TArray<HeldType*> TakeTogether(const TConstArrayView<int32> Ids)
		{
			TMap<int16, int16> Parted;

			for (const int32 Id : Ids)
			{
				const int16 Before = Places[Id];

				if (Before == LeftAlone)
				{
					Named.Add(Id);
				}

				if (!Parted.Contains(Before))
				{
					// A copy, since what it is copied from moves as the list grows.
					HeldType Set = Before == LeftAlone ? HeldType() : HeldType(Held[Before]);
					Parted.Add(Before, static_cast<int16>(Held.Add(MoveTemp(Set))));
				}

				Places[Id] = Parted[Before];
			}

			TArray<HeldType*> Sets;

			for (const TPair<int16, int16>& Each : Parted)
			{
				Sets.Add(&Held[Each.Value]);
			}

			return Sets;
		}

		/**
		 * What is set on the units, to be written.
		 */
		TArrayView<HeldType> Written()
		{
			return Held;
		}

	private:
		/**
		 * The place of a unit that is left alone.
		 */
		static constexpr int16 LeftAlone = -1;

		/**
		 * Where what is set on each unit of the rig stands in `Held`; none for one that is left alone.
		 */
		TStaticArray<int16, Count> Places;

		/**
		 * What is set on the units.
		 */
		TArray<HeldType> Held;

		/**
		 * The units that something is set on, in the order the entries came to them.
		 */
		TArray<int32> Named;
	};
}
