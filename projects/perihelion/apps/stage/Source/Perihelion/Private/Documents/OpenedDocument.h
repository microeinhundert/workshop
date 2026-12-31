#pragma once

#include "Containers/ArrayView.h"
#include "Dom/JsonObject.h"
#include "Templates/SharedPointer.h"
#include "Templates/ValueOrError.h"

#include "Documents/StrictJson.h"
#include "Stage/Refusal.h"

/**
 * What the readers of the two documents of a Track do alike: they open one, and name the rule it breaks.
 */
namespace Perihelion::OpenedDocument
{
	/**
	 * What a document holds once its text is taken and its `Version` is the one the stage knows, or why it is refused.
	 * One of another version is refused for that alone, since nothing else in it can be told right from wrong.
	 */
	TValueOrError<TSharedRef<FJsonObject>, FRefusal> Of(TConstArrayView<uint8> Bytes, int32 MostBytes, int32 Version, const StrictJson::FMemory& Memory = {});

	/**
	 * The refusal of a field for a rule of the format, by the rule's name in
	 * `projects/perihelion/packages/score/SPECIFICATION.md`: `Lanes[0].Id is ... (one-lane-id).`.
	 */
	FRefusal Breaking(const TCHAR* Rule, const FString& Field, const FString& Why);
}
