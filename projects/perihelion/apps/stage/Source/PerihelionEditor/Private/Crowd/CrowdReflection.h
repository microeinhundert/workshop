#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"
#include "UObject/UnrealType.h"

/**
 * Sets the fields an engine asset keeps behind its editor's details panel (the GPU animation's sequences and layers),
 * by their reflected names: a field that is missing, or of another type, fails as a value naming the asset and the
 * field, so an engine upgrade that renames one stops the Generator with the reason.
 */
namespace Perihelion::CrowdReflection
{
	/**
	 * Sets a reflected field of an object to a value of its own type.
	 */
	template <typename TValue> TValueOrError<void, FString> Set(UObject& Object, const TCHAR* Field, const TValue& Value)
	{
		const FProperty* const Property = Object.GetClass()->FindPropertyByName(Field);

		if constexpr (std::is_same_v<TValue, bool>)
		{
			if (const FBoolProperty* const Flag = CastField<FBoolProperty>(Property))
			{
				Flag->SetPropertyValue_InContainer(&Object, Value);

				return MakeValue();
			}
		}
		else if (Property && Property->GetElementSize() == sizeof(TValue) && Property->ArrayDim == 1)
		{
			*Property->ContainerPtrToValuePtr<TValue>(&Object) = Value;

			return MakeValue();
		}

		return MakeError(FString::Printf(TEXT("%s has no field %s of the type the crowd sets."), *Object.GetPathName(), Field));
	}
}
