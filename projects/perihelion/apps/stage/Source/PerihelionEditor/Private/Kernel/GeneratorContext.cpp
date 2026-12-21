#include "Kernel/GeneratorContext.h"

#include "Animation/AnimData/IAnimationDataModel.h"
#include "Animation/AnimSequence.h"
#include "Animation/Skeleton.h"
#include "AssetCompilingManager.h"
#include "AssetRegistry/AssetRegistryModule.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/LightComponentBase.h"
#include "EdGraph/EdGraphNode.h"
#include "EdGraph/EdGraphPin.h"
#include "Engine/Level.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/SkeletalMeshSourceModel.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshSourceData.h"
#include "Engine/Texture.h"
#include "Engine/World.h"
#include "GameFramework/Actor.h"
#include "HAL/FileManager.h"
#include "Logging/StructuredLog.h"
#include "MaterialShared.h"
#include "Materials/Material.h"
#include "Materials/MaterialInstance.h"
#include "Materials/MaterialInterface.h"
#include "Materials/MaterialParameterCollection.h"
#include "MeshDescription.h"
#include "Misc/DateTime.h"
#include "Misc/DefinePrivateMemberPtr.h"
#include "Misc/PackageName.h"
#include "Misc/Paths.h"
#include "Misc/ScopeExit.h"
#include "NiagaraEmitterHandle.h"
#include "NiagaraSystem.h"
#include "RHIGlobals.h"
#include "RenderingThread.h"
#include "Serialization/EditorBulkData.h"
#include "UObject/AssetRegistryTagsContext.h"
#include "UObject/Package.h"
#include "UObject/SavePackage.h"
#include "UObject/UObjectHash.h"

#include "PerihelionGenerateLog.h"
#include "StageAssets.h"

// The editor draws an asset's bulk data identifier at random when the bulk data first gets a payload (`FEditorBulkData::UpdatePayloadImpl`) and offers no way to set it: the identifier, the
// functions that keep the bulk data registry in step with it, and the bulk data of a texture's and a mesh's source are reached past their access, with the engine's own means for it.
UE_DEFINE_PRIVATE_MEMBER_PTR(FGuid, PerihelionBulkDataId, UE::Serialization::FEditorBulkData, BulkDataId);
UE_DEFINE_PRIVATE_MEMBER_PTR(void(), PerihelionUnregisterBulkData, UE::Serialization::FEditorBulkData, Unregister);
UE_DEFINE_PRIVATE_MEMBER_PTR(void(UObject*, const TCHAR*, bool), PerihelionRegisterBulkData, UE::Serialization::FEditorBulkData, Register);
UE_DEFINE_PRIVATE_MEMBER_PTR(UE::Serialization::FEditorBulkData, PerihelionTextureSourceBulkData, FTextureSource, BulkData);
UE_DEFINE_PRIVATE_MEMBER_PTR(UE::Serialization::FEditorBulkData, PerihelionMeshDescriptionBulkData, FMeshDescriptionBulkData, BulkData);
UE_DEFINE_PRIVATE_MEMBER_PTR(TObjectPtr<USkeletalMeshDescriptionBulkData>, PerihelionSkeletalMeshSourceBulkData, FSkeletalMeshSourceModel, MeshDescriptionBulkData);

// A skeleton's GUID, which keys the compatibility of the animations and mirror tables made on it and the derived data of its animations, is drawn at random as the skeleton is made and has
// no setter: it is reached past its access the same way.
UE_DEFINE_PRIVATE_MEMBER_PTR(FGuid, PerihelionSkeletonGuid, USkeleton, Guid);

namespace Perihelion
{
	namespace
	{
		/** The flags of an asset that lives in its own package and is saved with it. */
		constexpr EObjectFlags AssetFlags = RF_Public | RF_Standalone;

		/**
		 * The errors of compiling a material's shaders for this machine, if any. A commandlet renders nothing, so the engine compiles no material while the Generator runs: each is compiled
		 * here, to completion, in a resource of its own. An instance with its own static permutation (a switch, a shading model) is compiled as itself; one without draws with its parent's
		 * shaders, which are checked as the parent.
		 */
		TOptional<FString> CompileError(UMaterialInterface& Material)
		{
			UMaterialInstance* const Instance = Cast<UMaterialInstance>(&Material);

			if (Instance && !Instance->bHasStaticPermutationResource)
			{
				return {};
			}

			FMaterialResource* const Resource = new FMaterialResource();
			Resource->SetMaterial(Material.GetMaterial(), Instance, GMaxRHIShaderPlatform);
			Resource->CacheShaders(GMaxRHIShaderPlatform, EMaterialShaderPrecompileMode::Synchronous);

			// The compiled shader map reaches the resource by a command to the rendering thread, which must have run before the resource can go.
			FlushRenderingCommands();
			const TArray<FString> Errors = Resource->GetCompileErrors();
			FMaterial::DeferredDelete(Resource);
			FlushRenderingCommands();

			if (Errors.IsEmpty())
			{
				return {};
			}

			return FString::Join(Errors, TEXT("\n"));
		}

		/** Sets a GUID property of an object, whatever its access. */
		void SetGuid(UObject& Object, const UClass& Owner, const TCHAR* Property, const FGuid& Value)
		{
			const FStructProperty* const Field = CastFieldChecked<FStructProperty>(Owner.FindPropertyByName(Property));
			*Field->ContainerPtrToValuePtr<FGuid>(&Object) = Value;
		}

		/** Sets a GUID property of an object, whatever its access, to a value derived from the object's path and the property's name. */
		void SetStableGuid(UObject& Object, const UClass& Owner, const TCHAR* Property)
		{
			SetGuid(Object, Owner, Property, FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/%s"), *Object.GetPathName(), Property)));
		}

		/** A skeleton's bones as text, each its name, its parent and its reference pose: what the skeleton's GUID stands for. */
		FString BoneHierarchy(const FReferenceSkeleton& Bones)
		{
			TStringBuilder<8192> Text;

			for (int32 Bone = 0; Bone < Bones.GetRawBoneNum(); ++Bone)
			{
				const FMeshBoneInfo& Info = Bones.GetRawRefBoneInfo()[Bone];
				Text.Appendf(TEXT("%s<%d:%s;"), *Info.Name.ToString(), Info.ParentIndex, *Bones.GetRawRefBonePose()[Bone].ToString());
			}

			return FString(Text);
		}

		/** Whether a property is content for `ContentGuid`: saved, and not a GUID, which is an identity. */
		bool IsContent(const FProperty& Property)
		{
			const FStructProperty* const Struct = CastField<FStructProperty>(&Property);

			return !Property.HasAnyPropertyFlags(CPF_Transient | CPF_DuplicateTransient) && !(Struct && Struct->Struct == TBaseStructure<FGuid>::Get()) && !Property.IsA<FDelegateProperty>() && !Property.IsA<FMulticastDelegateProperty>();
		}

		/** A value's text for `ContentGuid`: a struct's content fields, an array's elements in order, a map's or a set's sorted, an object of the content by its place and any other by its path. */
		FString ContentText(const FProperty& Property, const void* const Value, const TConstArrayView<const UObject*> Content)
		{
			if (const FStructProperty* const Struct = CastField<FStructProperty>(&Property))
			{
				TStringBuilder<256> Text;
				Text << TEXT('(');

				for (TFieldIterator<FProperty> Field(Struct->Struct); Field; ++Field)
				{
					for (int32 Index = 0; IsContent(**Field) && Index < Field->ArrayDim; ++Index)
					{
						Text << Field->GetName() << TEXT('=') << ContentText(**Field, Field->ContainerPtrToValuePtr<void>(Value, Index), Content) << TEXT(',');
					}
				}

				Text << TEXT(')');

				return FString(Text.ToView());
			}

			if (const FArrayProperty* const Array = CastField<FArrayProperty>(&Property))
			{
				FScriptArrayHelper Elements(Array, Value);
				TArray<FString> Texts;

				for (int32 Index = 0; Index < Elements.Num(); ++Index)
				{
					Texts.Add(ContentText(*Array->Inner, Elements.GetRawPtr(Index), Content));
				}

				return FString::Printf(TEXT("[%s]"), *FString::Join(Texts, TEXT(",")));
			}

			if (const FMapProperty* const Map = CastField<FMapProperty>(&Property))
			{
				FScriptMapHelper Pairs(Map, Value);
				TArray<FString> Texts;

				for (FScriptMapHelper::FIterator Pair(Pairs); Pair; ++Pair)
				{
					Texts.Add(ContentText(*Map->KeyProp, Pairs.GetKeyPtr(Pair), Content) + TEXT(":") + ContentText(*Map->ValueProp, Pairs.GetValuePtr(Pair), Content));
				}

				Texts.Sort();

				return FString::Printf(TEXT("{%s}"), *FString::Join(Texts, TEXT(",")));
			}

			if (const FSetProperty* const Set = CastField<FSetProperty>(&Property))
			{
				FScriptSetHelper Elements(Set, Value);
				TArray<FString> Texts;

				for (FScriptSetHelper::FIterator Element(Elements); Element; ++Element)
				{
					Texts.Add(ContentText(*Set->ElementProp, Elements.GetElementPtr(Element), Content));
				}

				Texts.Sort();

				return FString::Printf(TEXT("{%s}"), *FString::Join(Texts, TEXT(",")));
			}

			if (const FObjectProperty* const Reference = CastField<FObjectProperty>(&Property))
			{
				const UObject* const Object = Reference->GetObjectPropertyValue(Value);
				const int32 Place = Content.Find(Object);

				return Place == INDEX_NONE ? GetPathNameSafe(Object) : FString::Printf(TEXT("#%d"), Place);
			}

			FString Text;
			Property.ExportTextItem_Direct(Text, Value, nullptr, nullptr, PPF_None);

			return Text;
		}

		/** The engine's base of the objects that sign their state with a GUID (a movie scene, its tracks and sections), found by its path, since the editor module does not link its module. */
		const UClass& SignedObjectClass()
		{
			const UClass* const Class = FindObject<UClass>(nullptr, TEXT("/Script/MovieScene.MovieSceneSignedObject"));
			checkf(Class, TEXT("The engine has no class /Script/MovieScene.MovieSceneSignedObject, whose signatures an animation sequence's keys carry."));

			return *Class;
		}

		/** Gives an asset's bulk data an identifier its owner's path and a name derive, re-registered under it; bulk data without a payload has none to give. */
		void SetStableBulkDataId(UE::Serialization::FEditorBulkData& BulkData, UObject& Owner, const TCHAR* Name)
		{
			if (!BulkData.HasPayloadData())
			{
				return;
			}

			(BulkData.*PerihelionUnregisterBulkData)();
			BulkData.*PerihelionBulkDataId = FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/%s"), *Owner.GetPathName(), Name));
			(BulkData.*PerihelionRegisterBulkData)(&Owner, TEXT("FGeneratorContext::Stabilise"), false);
		}

		/** A GUID held inside an asset, and the path that names where: the object's path and the property's. */
		struct FGuidHolder
		{
			FString Where;
			FGuid* Guid = nullptr;
		};

		/**
		 * Calls `Found` for every GUID a value of a property holds, through structs, arrays and the values of maps (a map's or a set's keys are left alone, since changing them would unhash
		 * them), and `Referenced` for every object it points at.
		 */
		void VisitGuids(const FProperty& Property, void* const Value, const FString& Where, const TFunctionRef<void(const FString&, FGuid&)>& Found, const TFunctionRef<void(UObject*)>& Referenced)
		{
			if (const FStructProperty* const Struct = CastField<FStructProperty>(&Property))
			{
				if (Struct->Struct == TBaseStructure<FGuid>::Get())
				{
					Found(Where, *static_cast<FGuid*>(Value));
					return;
				}

				for (TFieldIterator<FProperty> Field(Struct->Struct); Field; ++Field)
				{
					for (int32 Index = 0; Index < Field->ArrayDim; ++Index)
					{
						VisitGuids(**Field, Field->ContainerPtrToValuePtr<void>(Value, Index), FString::Printf(TEXT("%s.%s[%d]"), *Where, *Field->GetName(), Index), Found, Referenced);
					}
				}
			}
			else if (const FArrayProperty* const Array = CastField<FArrayProperty>(&Property))
			{
				FScriptArrayHelper Elements(Array, Value);

				for (int32 Index = 0; Index < Elements.Num(); ++Index)
				{
					VisitGuids(*Array->Inner, Elements.GetRawPtr(Index), FString::Printf(TEXT("%s[%d]"), *Where, Index), Found, Referenced);
				}
			}
			else if (const FMapProperty* const Map = CastField<FMapProperty>(&Property))
			{
				FScriptMapHelper Pairs(Map, Value);
				int32 Ordinal = 0;

				for (FScriptMapHelper::FIterator Pair(Pairs); Pair; ++Pair)
				{
					VisitGuids(*Map->ValueProp, Pairs.GetValuePtr(Pair.GetInternalIndex()), FString::Printf(TEXT("%s{%d}"), *Where, Ordinal++), Found, Referenced);
				}
			}
			else if (const FObjectPropertyBase* const Reference = CastField<FObjectPropertyBase>(&Property))
			{
				Referenced(Reference->GetObjectPropertyValue(Value));
			}
		}

		/** `VisitGuids` over every property of an object. */
		void VisitGuids(UObject& Object, const FString& Where, const TFunctionRef<void(const FString&, FGuid&)>& Found, const TFunctionRef<void(UObject*)>& Referenced)
		{
			for (TFieldIterator<FProperty> Field(Object.GetClass()); Field; ++Field)
			{
				for (int32 Index = 0; Index < Field->ArrayDim; ++Index)
				{
					VisitGuids(**Field, Field->ContainerPtrToValuePtr<void>(&Object, Index), FString::Printf(TEXT("%s.%s[%d]"), *Where, *Field->GetName(), Index), Found, Referenced);
				}
			}
		}

		/**
		 * Gives every GUID an asset and the objects inside it hold (their reflected properties and their graph pins' ids) a value derived from where it is first held, in the order of those
		 * paths, and the same value wherever the old one recurs, so references between them hold. A GUID that an object outside the asset's package holds too (the version of an engine
		 * script a node calls) belongs to that object and is kept; `Seeded` gives some GUIDs their values up front.
		 */
		void StabiliseGuidsWithin(UObject& Root, TMap<FGuid, FGuid> Seeded)
		{
			const UPackage* const Package = Root.GetPackage();
			TArray<UObject*> Objects = {&Root};
			GetObjectsWithOuter(&Root, Objects, true);
			Objects.Sort([](const UObject& Left, const UObject& Right) {
				return Left.GetPathName() < Right.GetPathName();
			});

			TArray<FGuidHolder> Holders;
			TSet<FGuid> Foreign;
			TSet<UObject*> ForeignObjects;
			const auto Hold = [&Holders](const FString& Where, FGuid& Guid) {
				Holders.Add({Where, &Guid});
			};
			const auto Remember = [&Foreign](const FString&, FGuid& Guid) {
				Foreign.Add(Guid);
			};
			const auto Ignore = [](UObject*) {};
			const auto Reach = [&](UObject* const Object) {
				if (Object && Object->GetPackage() != Package && !ForeignObjects.Contains(Object))
				{
					ForeignObjects.Add(Object);
					VisitGuids(*Object, Object->GetPathName(), Remember, Ignore);
				}
			};

			for (UObject* const Object : Objects)
			{
				const FString Path = Object->GetPathName();
				VisitGuids(*Object, Path, Hold, Reach);

				if (UEdGraphNode* const Node = Cast<UEdGraphNode>(Object))
				{
					for (int32 Pin = 0; Pin < Node->Pins.Num(); ++Pin)
					{
						Holders.Add({FString::Printf(TEXT("%s/Pin%d"), *Path, Pin), &Node->Pins[Pin]->PinId});
					}
				}
			}

			Holders.StableSort([](const FGuidHolder& Left, const FGuidHolder& Right) {
				return Left.Where < Right.Where;
			});

			TMap<FGuid, FGuid> Stable = MoveTemp(Seeded);

			for (const FGuidHolder& Holder : Holders)
			{
				if (Holder.Guid->IsValid() && !Foreign.Contains(*Holder.Guid) && !Stable.Contains(*Holder.Guid))
				{
					Stable.Add(*Holder.Guid, FGeneratorContext::StableGuid(Holder.Where));
				}
			}

			for (const FGuidHolder& Holder : Holders)
			{
				if (const FGuid* const Derived = Stable.Find(*Holder.Guid))
				{
					*Holder.Guid = *Derived;
				}
			}
		}

		/**
		 * A Niagara system draws a GUID at random for each emitter handle, script version, graph node, pin and variable as it is made, and hashes them into the keys of its compiled data, so a
		 * step stabilises a system before compiling it. Each handle's id derives from the system's path and the handle's name, and its id name follows its id, as Niagara names it.
		 */
		void StabiliseNiagaraSystem(UNiagaraSystem& System)
		{
			TMap<FGuid, FGuid> HandleIds;

			for (const FNiagaraEmitterHandle& Handle : System.GetEmitterHandles())
			{
				HandleIds.Add(Handle.GetId(), FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/%s"), *System.GetPathName(), *Handle.GetName().ToString())));
			}

			StabiliseGuidsWithin(System, MoveTemp(HandleIds));
			const FNameProperty* const IdNameField = CastFieldChecked<FNameProperty>(FNiagaraEmitterHandle::StaticStruct()->FindPropertyByName(TEXT("IdName")));

			for (FNiagaraEmitterHandle& Handle : System.GetEmitterHandles())
			{
				IdNameField->SetPropertyValue_InContainer(&Handle, FName(*Handle.GetId().ToString()));
			}
		}
	}

	FGeneratorContext::FGeneratorContext() = default;

	FGeneratorContext::~FGeneratorContext()
	{
		for (const TStrongObjectPtr<UWorld>& Map : Maps)
		{
			Map->DestroyWorld(false);
		}
	}

	FGuid FGeneratorContext::StableGuid(const FStringView Key)
	{
		return FGuid::NewDeterministicGuid(Key);
	}

	FGuid FGeneratorContext::ContentGuid(const FStringView Key, const TConstArrayView<const UObject*> Content)
	{
		TStringBuilder<16384> Text;
		Text << Key;

		for (int32 Place = 0; Place < Content.Num(); ++Place)
		{
			Text << TEXT("\n#") << Place;

			if (!Content[Place])
			{
				continue;
			}

			const UObject& Object = *Content[Place];
			Text << TEXT(' ') << Object.GetClass()->GetPathName();

			for (TFieldIterator<FProperty> Field(Object.GetClass()); Field; ++Field)
			{
				for (int32 Index = 0; IsContent(**Field) && Index < Field->ArrayDim; ++Index)
				{
					Text << TEXT(' ') << Field->GetName() << TEXT('=') << ContentText(**Field, Field->ContainerPtrToValuePtr<void>(&Object, Index), Content);
				}
			}
		}

		return StableGuid(Text.ToView());
	}

	void FGeneratorContext::Stabilise(UObject& Asset)
	{
		if (UStaticMesh* const Mesh = Cast<UStaticMesh>(&Asset))
		{
			for (int32 Model = 0; Model < Mesh->GetNumSourceModels(); ++Model)
			{
				if (FMeshDescriptionBulkData* const Source = Mesh->GetSourceModel(Model).GetMeshDescriptionBulkData())
				{
					SetStableBulkDataId(Source->*PerihelionMeshDescriptionBulkData, *Mesh, *FString::Printf(TEXT("SourceModel%d"), Model));
				}
			}
		}

		// A skeletal mesh's source bulk data, as a static mesh's: an identity in the editor's bulk data registry, while the mesh's derived data keys on the payload's hash.
		if (USkeletalMesh* const Mesh = Cast<USkeletalMesh>(&Asset))
		{
			for (int32 Model = 0; Model < Mesh->GetNumSourceModels(); ++Model)
			{
				if (USkeletalMeshDescriptionBulkData* const Source = Mesh->GetSourceModel(Model).*PerihelionSkeletalMeshSourceBulkData)
				{
					SetStableBulkDataId(Source->GetBulkData().*PerihelionMeshDescriptionBulkData, *Mesh, *FString::Printf(TEXT("SourceModel%d"), Model));
				}
			}
		}

		// A skeleton's GUID keys its animations' derived data and tells them and its mirror tables whether its bones changed since they were made: it derives from the path and the bones.
		if (USkeleton* const Skeleton = Cast<USkeleton>(&Asset))
		{
			Skeleton->*PerihelionSkeletonGuid = StableGuid(FString::Printf(TEXT("%s/Guid/%s"), *Skeleton->GetPathName(), *BoneHierarchy(Skeleton->GetReferenceSkeleton())));
		}

		// An animation sequence keeps its keys in a movie scene whose objects each sign their state with a GUID drawn at random at every change. A signature stands for the state it signs (the
		// engine can be set to key a sequence's derived data by it), so each derives from its object's path and the content GUID the engine hashes from the keys.
		if (const UAnimSequence* const Sequence = Cast<UAnimSequence>(&Asset))
		{
			const FString Keys = Sequence->GetDataModel()->GenerateGuid().ToString();
			const UClass& Signed = SignedObjectClass();

			ForEachObjectWithOuter(Sequence, [&Keys, &Signed](UObject* const Inner) {
				if (Inner->IsA(&Signed))
				{
					SetGuid(*Inner, Signed, TEXT("Signature"), StableGuid(FString::Printf(TEXT("%s/Signature/%s"), *Inner->GetPathName(), *Keys)));
				}
			}, true);
		}

		if (UMaterialInterface* const Material = Cast<UMaterialInterface>(&Asset))
		{
			SetStableGuid(*Material, *UMaterialInterface::StaticClass(), TEXT("LightingGuid"));
		}

		if (UTexture* const Texture = Cast<UTexture>(&Asset))
		{
			Texture->SetLightingGuid(FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/LightingGuid"), *Texture->GetPathName())));
			SetStableBulkDataId(Texture->Source.*PerihelionTextureSourceBulkData, *Texture, TEXT("Source"));
		}

		if (UNiagaraSystem* const System = Cast<UNiagaraSystem>(&Asset))
		{
			StabiliseNiagaraSystem(*System);
		}

		if (const UWorld* const World = Cast<UWorld>(&Asset))
		{
			World->PersistentLevel->LevelBuildDataId = FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/LevelBuildDataId"), *World->PersistentLevel->GetPathName()));

			for (AActor* const Actor : World->PersistentLevel->Actors)
			{
				if (!Actor)
				{
					continue;
				}

				SetStableGuid(*Actor, *AActor::StaticClass(), TEXT("ActorGuid"));

				// A material instance an actor's part makes as it is built (the haze's) is saved with the map, its lighting key drawn at random like an asset's.
				ForEachObjectWithOuter(Actor, [](UObject* const Inner) {
					if (UMaterialInterface* const Material = Cast<UMaterialInterface>(Inner))
					{
						SetStableGuid(*Material, *UMaterialInterface::StaticClass(), TEXT("LightingGuid"));
					}
				}, true);

				for (ULightComponentBase* const Light : TInlineComponentArray<ULightComponentBase*>(Actor))
				{
					SetStableGuid(*Light, *ULightComponentBase::StaticClass(), TEXT("LightGuid"));
					SetStableGuid(*Light, *ULightComponentBase::StaticClass(), TEXT("OriginalLightGuid"));
				}

				// The save draws a seed at random for a component without one, and draws again for one equal to the hash of its path, so the seed derives from the path another way.
				for (UInstancedStaticMeshComponent* const Instances : TInlineComponentArray<UInstancedStaticMeshComponent*>(Actor))
				{
					const FGuid Seed = FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/InstancingRandomSeed"), *Instances->GetPathName()));
					Instances->InstancingRandomSeed = static_cast<int32>(Seed.A | 1u);
				}
			}
		}
	}

	UObject& FGeneratorContext::NewAssetOfClass(const FString& PackageName, UClass& Class)
	{
		UPackage& Package = CreateAssetPackage(PackageName);
		UObject* const Asset = NewObject<UObject>(&Package, &Class, FName(FPackageName::GetShortName(PackageName)), AssetFlags);

		FAssetRegistryModule::AssetCreated(Asset);
		Assets.Emplace(Asset);

		return *Asset;
	}

	UWorld& FGeneratorContext::NewMap(const FString& PackageName)
	{
		UPackage& Package = CreateAssetPackage(PackageName);
		const FWorldInitializationValues Values = FWorldInitializationValues().CreateAISystem(false).CreateNavigation(false).CreateWorldPartition(false).ShouldSimulatePhysics(false);
		UWorld* const World = UWorld::CreateWorld(EWorldType::Inactive, false, FName(FPackageName::GetShortName(PackageName)), &Package, true, ERHIFeatureLevel::Num, &Values);
		World->SetFlags(AssetFlags);

		FAssetRegistryModule::AssetCreated(World);
		Maps.Emplace(World);

		return *World;
	}

	UObject* FGeneratorContext::FindOfClass(const FString& PackageName, UClass& Class)
	{
		const FString ObjectPath = StageAssets::ObjectPath(PackageName);
		UObject* Asset = FindObject<UObject>(nullptr, *ObjectPath);

		if (!Asset)
		{
			Asset = StaticLoadObject(&Class, nullptr, *ObjectPath, nullptr, LOAD_NoWarn | LOAD_Quiet);
		}

		return Asset && Asset->IsA(&Class) ? Asset : nullptr;
	}

	UMaterialInterface* FGeneratorContext::FindMaterial(const FStringView Name)
	{
		return Find<UMaterialInterface>(StageAssets::MaterialPath(Name));
	}

	UMaterialParameterCollection* FGeneratorContext::FindShowCollection()
	{
		return Find<UMaterialParameterCollection>(StageAssets::MaterialPath(StageAssets::ShowCollection));
	}

	TValueOrError<void, FString> FGeneratorContext::SaveAll()
	{
		FAssetCompilingManager::Get().FinishAllCompilation();

		const TArrayView<const TStrongObjectPtr<UObject>> Unsaved = MakeArrayView(Assets).RightChop(SavedAssets);

		// Every material is checked before any asset is saved, so a step that fails leaves `Content/` as the earlier run wrote it.
		for (const TStrongObjectPtr<UObject>& Asset : Unsaved)
		{
			if (UMaterialInterface* const Material = Cast<UMaterialInterface>(Asset.Get()))
			{
				if (const TOptional<FString> Error = CompileError(*Material))
				{
					return MakeError(FString::Printf(TEXT("The material %s does not compile: %s"), *Material->GetPathName(), **Error));
				}
			}
		}

		for (const TStrongObjectPtr<UObject>& Asset : Unsaved)
		{
			TValueOrError<void, FString> Saved = Save(*Asset);

			if (Saved.HasError())
			{
				return Saved;
			}
		}

		SavedAssets = Assets.Num();

		for (const TStrongObjectPtr<UWorld>& Map : Maps)
		{
			TValueOrError<void, FString> Saved = Save(*Map);
			Map->DestroyWorld(false);

			if (Saved.HasError())
			{
				Maps.Reset();

				return Saved;
			}
		}

		Maps.Reset();

		return MakeValue();
	}

	TValueOrError<void, FString> FGeneratorContext::RemoveUnsaved(const TConstArrayView<const TCHAR*> Folders) const
	{
		for (const TCHAR* const Folder : Folders)
		{
			TArray<FString> Files;
			IFileManager::Get().FindFilesRecursive(Files, *FPackageName::LongPackageNameToFilename(FString(Folder) + TEXT("/")), TEXT("*.*"), true, false);
			Files.Sort();

			for (const FString& File : Files)
			{
				if (SavedFiles.Contains(FPaths::ConvertRelativePathToFull(File)))
				{
					continue;
				}

				if (!IFileManager::Get().Delete(*File, false, true, true))
				{
					return MakeError(FString::Printf(TEXT("The run could not delete %s, which an earlier run wrote and this one does not."), *File));
				}

				UE_LOGFMT(LogPerihelionGenerate, Display, "Deleted {File}, which this run does not write", File);
			}
		}

		return MakeValue();
	}

	UPackage& FGeneratorContext::CreateAssetPackage(const FString& PackageName)
	{
		UPackage* const Package = CreatePackage(*PackageName);
		Package->SetPersistentGuid(StableGuid(PackageName));

		// An asset of this name loaded earlier in the run (by `Find`) gives way to the new one.
		if (UObject* const Existing = StaticFindObjectFast(UObject::StaticClass(), Package, FName(FPackageName::GetShortName(PackageName))))
		{
			Existing->Rename(nullptr, GetTransientPackage(), REN_DontCreateRedirectors | REN_NonTransactional);
		}

		return *Package;
	}

	TValueOrError<void, FString> FGeneratorContext::Save(UObject& Asset)
	{
		UPackage* const Package = Asset.GetPackage();
		const FString& Extension = Asset.IsA<UWorld>() ? FPackageName::GetMapPackageExtension() : FPackageName::GetAssetPackageExtension();
		const FString Filename = FPackageName::LongPackageNameToFilename(Package->GetName(), Extension);

		Stabilise(Asset);

		// A map's registry tags carry the time it is saved at (`DateModified`): the run writes the date the engine itself gives a save that must not depend on time, the earliest there is.
		const FDelegateHandle DateModified = FWorldDelegates::GetAssetTagsWithContext.AddLambda([](const UWorld*, FAssetRegistryTagsContext Tags) {
			Tags.AddTag(UObject::FAssetRegistryTag(TEXT("DateModified"), FDateTime::MinValue().ToString(), UObject::FAssetRegistryTag::TT_Chronological, UObject::FAssetRegistryTag::TD_Date));
		});
		ON_SCOPE_EXIT
		{
			FWorldDelegates::GetAssetTagsWithContext.Remove(DateModified);
		};

		// The engine refuses to save a new package over a file it has not loaded: the earlier run's file gives way only now, once its replacement is ready to be written.
		IFileManager::Get().Delete(*Filename, false, true, true);

		FSavePackageArgs Arguments;
		Arguments.TopLevelFlags = AssetFlags;

		if (!UPackage::SavePackage(Package, &Asset, *Filename, Arguments))
		{
			return MakeError(FString::Printf(TEXT("The engine could not save %s to %s."), *Package->GetName(), *Filename));
		}

		SavedFiles.Add(FPaths::ConvertRelativePathToFull(Filename));
		UE_LOGFMT(LogPerihelionGenerate, Display, "Saved {Package}", Package->GetName());

		return MakeValue();
	}
}
