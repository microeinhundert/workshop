#pragma once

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
	 * One channel of numbers of a head or a projector: where a command sets it and where the show's state has it.
	 */
	template <typename ParametersType, typename StateType> struct TNumberChannel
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
	};

	/**
	 * How a selection turns a channel at a place.
	 */
	FHeldNumber::FTurns TurnsOf(EMirrored Mirrored, const FPerihelionSelection& Selection, bool bIsPlaceMirrored);

	/**
	 * The range a value of a channel is kept in, by its path under a function's command; none for one any number suits.
	 */
	TOptional<CommandRanges::FRange> RangeOfValues(const TCHAR* Parameters, const TCHAR* Path);
}
