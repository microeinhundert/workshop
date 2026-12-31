#pragma once

#include "Containers/StaticArray.h"

#include "PerihelionNumbers.h"
#include "PerihelionSelection.h"
#include "Stage/CommandRanges.h"
#include "Stage/HeldNumber.h"

namespace Perihelion
{
	/**
	 * What a mirrored wing does to a channel of numbers.
	 */
	enum class EMirrored : uint8
	{
		/**
		 * Nothing.
		 */
		Never,

		/**
		 * It turns the pan the other way.
		 */
		Pan,

		/**
		 * It turns the tilt the other way.
		 */
		Tilt,

		/**
		 * It turns what a swing adds to the tilt the other way, and leaves the tilt itself, which has no other way.
		 */
		TiltSwing,
	};

	/**
	 * The role of the channels of a table that treats them all alike.
	 */
	enum class EAnyChannel : uint8
	{
		/**
		 * That of each.
		 */
		Any,
	};

	/**
	 * One channel of numbers of a head, a projector or a layer: where a command sets it, where
	 * the show's state has it, and what it is to the table's owner beside its value.
	 */
	template <typename ParametersType, typename StateType, typename RoleType = EAnyChannel> struct TNumberChannel
	{
		/**
		 * The path of its field in the command's parameters, as `CommandRanges` names it.
		 */
		const TCHAR* Path = TEXT("");

		/**
		 * What a command sets it to; none where the command does not reach it.
		 */
		const FPerihelionNumbers* (*AskedIn)(const ParametersType&) = nullptr;

		/**
		 * Its field in the state.
		 */
		double& (*FieldIn)(StateType&) = nullptr;

		/**
		 * What a mirrored wing does to it.
		 */
		EMirrored Mirrored = EMirrored::Never;

		/**
		 * What it is to the table's owner.
		 */
		RoleType Role = RoleType();
	};

	// NOLINTBEGIN(readability-redundant-parentheses): the check takes a table that a template is given for one in parentheses.
	/**
	 * The places in a table of its channels of some roles, read off its rows as it compiles.
	 */
	template <const auto& Channels, auto... Roles> consteval auto PlacesOf()
	{
		/**
		 * Whether a channel has one of them.
		 */
		constexpr auto HasRole = [](const auto& Channel) {
			return ((Channel.Role == Roles) || ...);
		};
		constexpr int32 Count = [HasRole] {
			int32 Found = 0;

			for (const auto& Channel : Channels)
			{
				Found += HasRole(Channel) ? 1 : 0;
			}

			return Found;
		}();
		static_assert(Count > 0, "The table has a channel of these roles.");
		TStaticArray<int32, Count> Places;
		int32 Next = 0;

		for (int32 Place = 0; Place < static_cast<int32>(UE_ARRAY_COUNT(Channels)); ++Place)
		{
			if (HasRole(Channels[Place]))
			{
				Places[Next++] = Place;
			}
		}

		return Places;
	}

	/**
	 * The place in a table of its one channel of a role.
	 */
	template <const auto& Channels, auto Role> consteval int32 PlaceOf()
	{
		constexpr auto Places = PlacesOf<Channels, Role>();
		static_assert(Places.Num() == 1, "The table has one channel of this role.");

		return Places[0];
	}
	// NOLINTEND(readability-redundant-parentheses)

	/**
	 * How a selection turns a channel at a place.
	 */
	FHeldNumber::FTurns TurnsOf(EMirrored Mirrored, const FPerihelionSelection& Selection, bool bIsPlaceMirrored);

	/**
	 * The range a value of a channel is kept in, by its path under a function's command; none for one any number suits.
	 */
	TOptional<CommandRanges::FRange> RangeOfValues(const TCHAR* Parameters, const TCHAR* Path);
}
