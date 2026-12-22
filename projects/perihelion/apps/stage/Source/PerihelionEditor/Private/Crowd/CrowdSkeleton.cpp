#include "Crowd/CrowdSkeleton.h"

#include "Animation/BlendProfile.h"
#include "Animation/MirrorDataTable.h"
#include "Animation/Skeleton.h"
#include "Engine/SkeletalMesh.h"

#include "Kernel/GeneratorContext.h"
#include "PerihelionCrowd.h"

namespace Perihelion::CrowdSkeleton
{
	namespace
	{
		/**
		 * The roots of the arm layer's mask.
		 */
		constexpr const TCHAR* ArmRoots[] = {TEXT("clavicle_l"), TEXT("clavicle_r")};
	}

	TValueOrError<FWritten, FString> Write(FGeneratorContext& Context, const FStringView Name, const TConstArrayView<CrowdCast::FBody> Bodies)
	{
		USkeleton& Skeleton = Context.NewAsset<USkeleton>(CrowdAssets::Path(FString::Printf(TEXT("SK_%.*s"), Name.Len(), Name.GetData())));

		for (const CrowdCast::FBody& Body : Bodies)
		{
			if (!Skeleton.MergeAllBonesToBoneTree(Body.Mesh))
			{
				return MakeError(FString::Printf(TEXT("The body %s's bones do not fit the crowd's skeleton."), *Body.Mesh->GetPathName()));
			}
		}

		// The bones are complete: the skeleton's GUID derives from them now, before the mirror table and the clips copy
		// it.
		FGeneratorContext::Stabilise(Skeleton);

		UBlendProfile* const Arms = Skeleton.CreateNewBlendProfile(ArmsMask);
		Arms->Mode = EBlendProfileMode::BlendMask;

		for (const TCHAR* const Root : ArmRoots)
		{
			if (Skeleton.GetReferenceSkeleton().FindBoneIndex(Root) == INDEX_NONE)
			{
				return MakeError(FString::Printf(TEXT("The crowd's skeleton %s has no bone %s, the root of an arm."), *Skeleton.GetPathName(), Root));
			}

			Arms->SetBoneBlendScale(FName(Root), 1.0f, true, true);
		}

		UMirrorDataTable& MirrorTable = Context.NewAsset<UMirrorDataTable>(CrowdAssets::Path(FString::Printf(TEXT("MDT_%.*s"), Name.Len(), Name.GetData())));
		MirrorTable.RowStruct = FMirrorTableRow::StaticStruct();
		MirrorTable.Skeleton = &Skeleton;
		// Left for right by the bones' suffixes; a bone on the centre line (the spine, the head) is its own mirror,
		// said so rather than left to the engine's fallback, which warns per bone.
		MirrorTable.MirrorFindReplaceExpressions = {FMirrorFindReplaceExpression(TEXT("_l"), TEXT("_r"), EMirrorFindReplaceMethod::Suffix), FMirrorFindReplaceExpression(TEXT("_r"), TEXT("_l"), EMirrorFindReplaceMethod::Suffix),
			FMirrorFindReplaceExpression(TEXT("^(.*)$"), TEXT("$1"), EMirrorFindReplaceMethod::RegularExpression)};
		MirrorTable.UpdateFromFindReplaceExpressions(UMirrorDataTable::FFindReplaceOptions::Sync());

		return MakeValue(FWritten{.Skeleton = &Skeleton, .MirrorTable = &MirrorTable});
	}
}
