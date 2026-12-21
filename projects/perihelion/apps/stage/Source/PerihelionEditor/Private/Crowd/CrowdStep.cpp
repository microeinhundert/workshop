#include "Animation/AnimSequenceTransformProviderData.h"
#include "Animation/BlendProfile.h"
#include "Animation/MirrorDataTable.h"
#include "Animation/Skeleton.h"
#include "Engine/SkeletalMesh.h"
#include "Materials/Material.h"
#include "Materials/MaterialExpression.h"
#include "Misc/SecureHash.h"
#include "UObject/UnrealType.h"

#include "Crowd/CrowdAnimation.h"
#include "Crowd/CrowdCast.h"
#include "Crowd/CrowdMeshes.h"
#include "Crowd/CrowdReflection.h"
#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Kernel/MaterialAssetWriter.h"
#include "Performer/PerformerCast.h"
#include "PerihelionCrowd.h"
#include "PerihelionPerformer.h"

namespace Perihelion::CrowdStep
{
	namespace
	{
		/**
		 * Keys the crowd's material by its graph. The engine finds a material's translation and shaders in the cache by its `StateId`, which it draws anew at every edit; the material writer derives it
		 * from the path alone, so an edited graph finds the shaders of an earlier one in the cache, and a run draws with whichever its translation and the cache's answer race to first (the people drawn
		 * in full read no look half the time). Derived from the path and the digest of the graph's text (every saved property of the material and of each expression, an object by its path), it is the
		 * same from run to run and changes with the graph; a key of the engine's own drawing (an identity, a lighting key) stays out, the writer having derived it already or the save deriving it.
		 */
		void KeyByGraph(UMaterial& Material)
		{
			FString Text;
			const auto Append = [&Text](const UObject& Object) {
				Text += Object.GetClass()->GetName();

				for (TFieldIterator<FProperty> Property(Object.GetClass()); Property; ++Property)
				{
					const FStructProperty* const Struct = CastField<FStructProperty>(*Property);

					if (Property->HasAnyPropertyFlags(CPF_Transient | CPF_DuplicateTransient) || (Struct && Struct->Struct == TBaseStructure<FGuid>::Get()))
					{
						continue;
					}

					Text += Property->GetName();
					Property->ExportTextItem_InContainer(Text, &Object, nullptr, nullptr, PPF_None);
				}
			};

			Append(Material);

			for (const UMaterialExpression* const Expression : Material.GetExpressions())
			{
				Append(*Expression);
			}

			Material.StateId = FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/Graph/%s"), *Material.GetPathName(), *FMD5::HashAnsiString(*Text)));
		}

		/** The blend profile that masks the arm layer: both clavicles and everything below them. */
		constexpr const TCHAR* ArmsMask = TEXT("Arms");
		constexpr const TCHAR* ArmRoots[] = {TEXT("clavicle_l"), TEXT("clavicle_r")};

		/** How bright a phone's screen is, nits: a phone filming a dark hall, at about half its brightness. */
		constexpr float ScreenNits = 350.0f;

		/**
		 * The material that dresses every person: the region in the mesh's second UV channel picks which of the person's look values colours it (skin, hair, top, a sleeve or bare arm, the
		 * bottom or a bare calf, shoes, a phone), as linear albedo and a roughness per material. The look comes from the custom data (`L0` to `L14`): an instance's in the crowd's instanced meshes,
		 * the primitive's on a person drawn in full near the lens.
		 */
		TValueOrError<void, FString> BuildCrowdMaterial(FMaterialGraph& Graph)
		{
			TArray<TPair<FName, FGraphValue>> Inputs = {{TEXT("Region"), Graph.TextureCoordinate(1)}};

			for (int32 Index = 0; Index < PerihelionCrowdLookCount; ++Index)
			{
				Inputs.Emplace(*FString::Printf(TEXT("L%d"), Index), Graph.CustomData(Index));
			}

			// The look values in `EPerihelionCrowdLook`'s order: skin 0-2, hair 3-5, top 6-8, bottom 9-11, sleeves 12, legs 13, screen 14.
			const FString Pick = TEXT(R"(
const float Part = floor(Region.x * 16.0);
const float3 Skin = float3(L0, L1, L2);
const float3 Top = float3(L6, L7, L8);
const float3 Bottom = float3(L9, L10, L11);
const float Sneakers = step(0.72, frac((L3 + 3.1 * L6 + 7.7 * L9) * 43.7));
)");

			const FString BaseColor = Pick + TEXT(R"(
if (Part < 0.5) return Skin;
if (Part < 1.5) return float3(L3, L4, L5);
if (Part < 2.5) return Top;
if (Part < 3.5) return L12 >= 0.25 ? Top : Skin;
if (Part < 4.5) return L12 >= 0.75 ? Top : Skin;
if (Part < 5.5) return Bottom;
if (Part < 6.5) return L13 >= 0.5 ? Bottom : Skin;
if (Part < 7.5) return lerp(float3(0.028, 0.027, 0.026), float3(0.55, 0.54, 0.52), Sneakers);
if (Part < 8.5) return float3(0.01, 0.01, 0.012);
return float3(0.03, 0.03, 0.032);
)");
			const FString Roughness = Pick + TEXT(R"(
if (Part < 0.5) return 0.48;
if (Part < 1.5) return 0.42;
if (Part < 6.5) return (Part > 2.5 && Part < 4.5 && L12 < 0.25) || (Part > 5.5 && L13 < 0.5) ? 0.48 : 0.86;
if (Part < 7.5) return 0.62;
if (Part < 8.5) return 0.08;
return 0.35;
)");
			const FString Emissive = Pick + FString::Printf(TEXT(R"(
return Part > 7.5 && Part < 8.5 ? %.1f * L14 * float3(0.86, 0.92, 1.0) : float3(0.0, 0.0, 0.0);
)"),
												ScreenNits);

			Graph.Connect(MP_BaseColor, Graph.Custom(TEXT("CrowdBaseColor"), CMOT_Float3, BaseColor, Inputs, {}));
			Graph.Connect(MP_Roughness, Graph.Custom(TEXT("CrowdRoughness"), CMOT_Float1, Roughness, Inputs, {}));
			Graph.Connect(MP_EmissiveColor, Graph.Custom(TEXT("CrowdScreen"), CMOT_Float3, Emissive, Inputs, {}));

			return MakeValue();
		}

		/** The GPU animation of a crowd mesh (`CrowdAnimation`): no pose mirroring nor blend tracking of the engine's, since a track's sequences mirror it and the part sets its weights. */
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
	}
}

PERIHELION_GENERATOR_STEP(Crowd, Perihelion::StepOrder::Crowd)
{
	using namespace Perihelion;
	using namespace Perihelion::CrowdStep;

	TValueOrError<TArray<CrowdCast::FBody>, FString> Cast = CrowdCast::Bodies();

	if (Cast.HasError())
	{
		return MakeError(Cast.StealError());
	}

	// The crowd's own skeleton, the bones of every body, with the arm layer's mask.
	USkeleton& Skeleton = Context.NewAsset<USkeleton>(CrowdAssets::Path(TEXT("SK_Crowd")));

	for (const CrowdCast::FBody& Body : Cast.GetValue())
	{
		if (!Skeleton.MergeAllBonesToBoneTree(Body.Mesh))
		{
			return MakeError(FString::Printf(TEXT("The body %s's bones do not fit the crowd's skeleton."), *Body.Mesh->GetPathName()));
		}
	}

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

	UMirrorDataTable& MirrorTable = Context.NewAsset<UMirrorDataTable>(CrowdAssets::Path(TEXT("MDT_Crowd")));
	MirrorTable.RowStruct = FMirrorTableRow::StaticStruct();
	MirrorTable.Skeleton = &Skeleton;
	// Left for right by the bones' suffixes; a bone on the centre line (the spine, the head) is its own mirror, said so rather than left to the engine's fallback, which warns per bone.
	MirrorTable.MirrorFindReplaceExpressions = {FMirrorFindReplaceExpression(TEXT("_l"), TEXT("_r"), EMirrorFindReplaceMethod::Suffix), FMirrorFindReplaceExpression(TEXT("_r"), TEXT("_l"), EMirrorFindReplaceMethod::Suffix),
		FMirrorFindReplaceExpression(TEXT("^(.*)$"), TEXT("$1"), EMirrorFindReplaceMethod::RegularExpression)};
	MirrorTable.UpdateFromFindReplaceExpressions(UMirrorDataTable::FFindReplaceOptions::Sync());

	const FMaterialSettings Settings = {.Usages = {MATUSAGE_SkeletalMesh, MATUSAGE_InstancedSkinnedMesh, MATUSAGE_Nanite}};
	TValueOrError<UMaterial*, FString> Material = MaterialAssetWriter::WriteGraphMaterial(Context, TEXT("M_Crowd"), Settings, BuildCrowdMaterial);

	if (Material.HasError())
	{
		return MakeError(Material.StealError());
	}

	KeyByGraph(*Material.GetValue());

	if (TValueOrError<void, FString> Compiled = MaterialAssetWriter::Compile({Material.GetValue()}); Compiled.HasError())
	{
		return MakeError(Compiled.StealError());
	}

	TValueOrError<TArray<FPerihelionCrowdMotionClip>, FString> Repertoire = CrowdCast::Repertoire(Context, Skeleton, Skeleton.GetReferenceSkeleton());

	if (Repertoire.HasError())
	{
		return MakeError(Repertoire.StealError());
	}

	UPerihelionCrowd& Crowd = Context.NewAsset<UPerihelionCrowd>(CrowdAssets::Path(CrowdAssets::Crowd));
	Crowd.Motions = Repertoire.GetValue();
	Crowd.MirrorTable = &MirrorTable;
	Crowd.ArmsMask = ArmsMask;

	for (const CrowdCast::FBody& Source : Cast.GetValue())
	{
		FPerihelionCrowdBody& Body = Crowd.Bodies.AddDefaulted_GetRef();
		Body.HeightMetres = static_cast<float>(Source.HeightMetres);

		for (int32 Look = 0; Look < PerihelionCrowdLookCount; ++Look)
		{
			Body.LookLayout.Add(static_cast<EPerihelionCrowdLook>(Look));
		}

		for (const bool bHoldsPhone : {false, true})
		{
			const FString Name = FString::Printf(TEXT("%s%s"), *Source.Name, bHoldsPhone ? TEXT("Phone") : TEXT(""));
			TValueOrError<USkeletalMesh*, FString> Mesh = CrowdMeshes::Write(Context, FString::Printf(TEXT("SKM_Crowd_%s"), *Name), *Source.Mesh, Skeleton, *Material.GetValue(), bHoldsPhone);

			if (Mesh.HasError())
			{
				return MakeError(Mesh.StealError());
			}

			TValueOrError<UAnimSequenceTransformProviderData*, FString> Animation = WriteAnimation(Context, FString::Printf(TEXT("ATP_Crowd_%s"), *Name), *Mesh.GetValue(), Repertoire.GetValue(), MirrorTable);

			if (Animation.HasError())
			{
				return MakeError(Animation.StealError());
			}

			(bHoldsPhone ? Body.PhoneMesh : Body.Mesh) = Mesh.GetValue();
			(bHoldsPhone ? Body.ActorPhoneMesh : Body.ActorMesh) = Mesh.GetValue();
			(bHoldsPhone ? Body.PhoneAnimation : Body.Animation) = Animation.GetValue();
		}
	}

	// The performer at the decks, on the crowd's skeleton and in its material.
	TValueOrError<TArray<FPerihelionPerformerClip>, FString> Moves = PerformerCast::Moves(Context, Skeleton);

	if (Moves.HasError())
	{
		return MakeError(Moves.StealError());
	}

	UPerihelionPerformer& Performer = Context.NewAsset<UPerihelionPerformer>(CrowdAssets::Path(PerformerAssets::Performer));
	Performer.Mesh = PerformerCast::Body(Crowd);
	Performer.Moves = Moves.StealValue();
	Performer.ArmsMask = ArmsMask;

	return MakeValue();
}
