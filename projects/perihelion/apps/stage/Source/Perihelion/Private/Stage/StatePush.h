#pragma once

#include "Containers/Array.h"

class FProperty;
struct FPerihelionStageState;

/**
 * What the stage pushes of its state to a client: `{"Type": "StageStateChanged", "Extent": "Whole", "State": {...}}`
 * with every field of the state, or the extent `Changes` with those fields alone that changed since the push before,
 * each whole, which a client lays over the state it has. UTF-8 JSON, the fields named and written as `GetState` answers
 * them, but shorter: below the state's own fields, an empty list, an empty name, an unset optional value, a parameter
 * that gives nothing (no values, phaser or swing) and a mask that gives nothing are left out, as a command of the
 * screens may leave them out.
 */
namespace Perihelion::StatePush
{
	/**
	 * Some of the state's own fields, in the order it declares them.
	 */
	using FFields = TArray<const FProperty*>;

	/**
	 * The fields that differ between two states.
	 */
	FFields ChangedBetween(const FPerihelionStageState& Before, const FPerihelionStageState& After);

	/**
	 * Copies some fields of a state into another.
	 */
	void Copy(const FFields& Fields, const FPerihelionStageState& From, FPerihelionStageState& To);

	/**
	 * The push of a whole state.
	 */
	TArray<uint8> WholeOf(const FPerihelionStageState& State);

	/**
	 * The push of the fields of a state that changed.
	 */
	TArray<uint8> ChangesOf(const FPerihelionStageState& State, const FFields& Changed);
}
