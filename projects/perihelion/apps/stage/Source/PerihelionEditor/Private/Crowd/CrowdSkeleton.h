#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

class UMirrorDataTable;
class USkeleton;
struct FReferenceSkeleton;

namespace Perihelion
{
	class FGeneratorContext;
}

/**
 * The crowd's skeleton: the bones of the cast, the arm layer's mask, and the table that mirrors a motion
 * left for right.
 */
namespace Perihelion::CrowdSkeleton
{
	/**
	 * The blend profile that masks the arm layer: both clavicles and everything below them.
	 */
	inline constexpr const TCHAR* ArmsMask = TEXT("Arms");

	/**
	 * The two assets `Write` leaves in the crowd's folder.
	 */
	struct FWritten
	{
		/**
		 * The skeleton, with the arm layer's mask on it.
		 */
		USkeleton* Skeleton = nullptr;

		/**
		 * The table that mirrors a motion on it left for right.
		 */
		UMirrorDataTable* MirrorTable = nullptr;
	};

	/**
	 * Writes the skeleton of the cast's bones as `SK_<Name>` and its mirror table as `MDT_<Name>` in the crowd's
	 * folder, the skeleton stabilised before the table and anything made on it later copies its GUID. Fails, naming
	 * the bone, where an arm's root is missing.
	 */
	TValueOrError<FWritten, FString> Write(FGeneratorContext& Context, FStringView Name, const FReferenceSkeleton& Bones);
}
