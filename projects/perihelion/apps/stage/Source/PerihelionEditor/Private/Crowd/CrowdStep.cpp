#include "Animation/AnimSequenceTransformProviderData.h"
#include "Animation/MirrorDataTable.h"
#include "Animation/Skeleton.h"
#include "Engine/SkeletalMesh.h"
#include "Logging/StructuredLog.h"

#include "Crowd/CrowdAnimation.h"
#include "Crowd/CrowdCast.h"
#include "Crowd/CrowdMeshes.h"
#include "Crowd/CrowdReflection.h"
#include "Crowd/CrowdSkeleton.h"
#include "Crowd/People/PeopleMaterials.h"
#include "CrowdSettlement.h"
#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Performer/PerformerCast.h"
#include "PerihelionCrowd.h"
#include "PerihelionGenerateLog.h"
#include "PerihelionPerformer.h"

namespace Perihelion::CrowdStep
{
	namespace
	{
		using CrowdSkeleton::ArmsMask;

		/**
		 * The GPU animation of a crowd mesh (`CrowdAnimation`): no pose mirroring nor blend tracking of the engine's,
		 * since a track's sequences mirror it and the part sets its weights.
		 */
		// NOLINTNEXTLINE(misc-const-correctness): the asset keeps pointers to the mesh and the mirror table, which the engine's fields hold as mutable.
		TValueOrError<UAnimSequenceTransformProviderData*, FString> WriteAnimation(FGeneratorContext& Context, const FString& Name, USkeletalMesh& Mesh, const TArray<FPerihelionCrowdMotionClip>& Repertoire, UMirrorDataTable& MirrorTable)
		{
			UAnimSequenceTransformProviderData& Animation = Context.NewAsset<UAnimSequenceTransformProviderData>(CrowdAssets::Path(Name));

			for (TValueOrError<void, FString> Set : {CrowdReflection::Set(Animation, TEXT("SkinnedAsset"), TObjectPtr<USkinnedAsset>(&Mesh)), CrowdReflection::Set(Animation, TEXT("Sequences"), CrowdAnimation::Sequences(Repertoire)),
					 CrowdReflection::Set(Animation, TEXT("Layers"), CrowdAnimation::Layers(ArmsMask)), CrowdReflection::Set(Animation, TEXT("MirrorDataTable"), TObjectPtr<UMirrorDataTable>(&MirrorTable)),
					 CrowdReflection::Set(Animation, TEXT("bEnablePoseMirroring"), false), CrowdReflection::Set(Animation, TEXT("bEnableBlendTracking"), false)})
			{
				if (Set.HasError())
				{
					return MakeError(Set.StealError());
				}
			}

			Animation.PostEditChange();

			return MakeValue(&Animation);
		}

		/**
		 * Writes a body of the cast for the crowd, empty-handed and with a phone: the mesh its instances draw, the one
		 * it wears near the lens and its GPU animation of the crowd's motions.
		 */
		TValueOrError<void, FString> WriteBody(FGeneratorContext& Context, const CrowdCast::FBody& Source, const FReferenceSkeleton& Bones, USkeleton& Skeleton, const TConstArrayView<UMaterialInterface*> Materials, UPerihelionCrowd& Crowd)
		{
			FPerihelionCrowdBody& Body = Crowd.Bodies.AddDefaulted_GetRef();
			Body.HeightMetres = static_cast<float>(Source.HeightMetres);
			Body.TypicalHeightMetres = static_cast<float>(Source.TypicalHeightMetres);

			for (int32 Look = 0; Look < PerihelionCrowdLookCount; ++Look)
			{
				Body.LookLayout.Add(static_cast<EPerihelionCrowdLook>(Look));
			}

			for (const bool bHoldsPhone : {false, true})
			{
				const FString Name = FString::Printf(TEXT("%s%s"), *Source.Name, bHoldsPhone ? TEXT("Phone") : TEXT(""));
				TValueOrError<USkeletalMesh*, FString> Mesh = CrowdMeshes::Write(Context, FString::Printf(TEXT("SKM_Crowd_%s"), *Name), Source.Meshes->Crowd, Bones, Skeleton, Materials, bHoldsPhone);
				TValueOrError<USkeletalMesh*, FString> Near = CrowdMeshes::Write(Context, FString::Printf(TEXT("SKM_Near_%s"), *Name), Source.Meshes->Near, Bones, Skeleton, Materials, bHoldsPhone);

				for (TValueOrError<USkeletalMesh*, FString>* const Each : {&Mesh, &Near})
				{
					if (Each->HasError())
					{
						return MakeError(Each->StealError());
					}
				}

				TValueOrError<UAnimSequenceTransformProviderData*, FString> Animation = WriteAnimation(Context, FString::Printf(TEXT("ATP_Crowd_%s"), *Name), *Mesh.GetValue(), Crowd.Motions, *Crowd.MirrorTable);

				if (Animation.HasError())
				{
					return MakeError(Animation.StealError());
				}

				(bHoldsPhone ? Body.PhoneMesh : Body.Mesh) = Mesh.GetValue();
				(bHoldsPhone ? Body.ActorPhoneMesh : Body.ActorMesh) = Near.GetValue();
				(bHoldsPhone ? Body.PhoneAnimation : Body.Animation) = Animation.GetValue();
			}

			return MakeValue();
		}
	}
}

/**
 * Writes the crowd and the performer: the cast's bodies as crowd meshes with their GPU animation, the motions and moves
 * recorded on the crowd's skeleton, the materials that draw everyone, and the two assets the stage loads them
 * through.
 */
PERIHELION_GENERATOR_STEP(Crowd, Perihelion::StepOrder::Crowd, ShowCollection, Textures)
{
	using namespace Perihelion;
	using namespace Perihelion::CrowdStep;

	TValueOrError<CrowdCast::FCast, FString> Built = CrowdCast::Cast();

	if (Built.HasError())
	{
		return MakeError(Built.StealError());
	}

	const CrowdCast::FCast& Cast = Built.GetValue();

	// The crowd's own skeleton, the bones of the cast, with the arm layer's mask and the mirror table.
	TValueOrError<CrowdSkeleton::FWritten, FString> Written = CrowdSkeleton::Write(Context, TEXT("Crowd"), Cast.Bones);

	if (Written.HasError())
	{
		return MakeError(Written.StealError());
	}

	USkeleton& Skeleton = *Written.GetValue().Skeleton;

	TValueOrError<TArray<UMaterialInterface*>, FString> Materials = PeopleMaterials::Write(Context);

	if (Materials.HasError())
	{
		return MakeError(Materials.StealError());
	}

	TValueOrError<TArray<FPerihelionCrowdMotionClip>, FString> Repertoire = CrowdCast::Repertoire(Context, Skeleton, Skeleton.GetReferenceSkeleton());

	if (Repertoire.HasError())
	{
		return MakeError(Repertoire.StealError());
	}

	UPerihelionCrowd& Crowd = Context.NewAsset<UPerihelionCrowd>(CrowdAssets::Path(CrowdAssets::Crowd));
	Crowd.Motions = Repertoire.GetValue();
	Crowd.MirrorTable = Written.GetValue().MirrorTable;
	Crowd.ArmsMask = ArmsMask;

	for (const CrowdCast::FBody& Source : Cast.Bodies)
	{
		if (TValueOrError<void, FString> Body = WriteBody(Context, Source, Cast.Bones, Skeleton, Materials.GetValue(), Crowd); Body.HasError())
		{
			return MakeError(Body.StealError());
		}
	}

	// Everyone in a place of their own, where nothing their motion does goes through a neighbour or a barrier.
	const CrowdSettlement::FSettled Settled = CrowdSettlement::Settle(Crowd);
	UE_LOGFMT(LogPerihelionGenerate, Display, "Crowd: {People} people settled, moved {Mean} m on average and {Farthest} m at most.", Settled.Places.Num(), Settled.MeanMove, Settled.FarthestMove);

	if (!Settled.Unsettled.IsEmpty())
	{
		const FPerihelionCrowdPlace& First = Settled.Places[Settled.Unsettled[0]];

		return MakeError(FString::Printf(TEXT("%d of the crowd find no place where their motion passes through nobody: the deepest goes %.1f cm into a neighbour or a barrier. The first stands at x %.2f, z %.2f on track %d."), Settled.Unsettled.Num(),
			Settled.Deepest, First.X, First.Z, First.Track));
	}

	Crowd.Places = Settled.Places;

	// The performer at the decks: a body of their own on the crowd's skeleton, in its materials.
	TValueOrError<USkeletalMesh*, FString> PerformerMesh = CrowdMeshes::Write(Context, TEXT("SKM_Performer"), Cast.Performer.Meshes->Near, Cast.Bones, Skeleton, Materials.GetValue(), false);

	if (PerformerMesh.HasError())
	{
		return MakeError(PerformerMesh.StealError());
	}

	TValueOrError<TArray<FPerihelionPerformerClip>, FString> Moves = PerformerCast::Moves(Context, Skeleton);

	if (Moves.HasError())
	{
		return MakeError(Moves.StealError());
	}

	UPerihelionPerformer& Performer = Context.NewAsset<UPerihelionPerformer>(CrowdAssets::Path(PerformerAssets::Performer));
	Performer.Mesh = PerformerMesh.GetValue();
	Performer.Moves = Moves.StealValue();
	Performer.ArmsMask = ArmsMask;

	return MakeValue();
}
