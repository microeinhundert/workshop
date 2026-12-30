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
#include "IO/IoHash.h"
#include "Logging/StructuredLog.h"
#include "Materials/Material.h"
#include "Materials/MaterialInterface.h"
#include "Materials/MaterialParameterCollection.h"
#include "MeshDescription.h"
#include "Misc/DateTime.h"
#include "Misc/DefinePrivateMemberPtr.h"
#include "Misc/FileHelper.h"
#include "Misc/PackageName.h"
#include "Misc/Paths.h"
#include "Misc/ScopeExit.h"
#include "NiagaraEmitterHandle.h"
#include "NiagaraSystem.h"
#include "Serialization/EditorBulkData.h"
#include "Sound/SoundWave.h"
#include "UObject/AssetRegistryTagsContext.h"
#include "UObject/Package.h"
#include "UObject/SavePackage.h"
#include "UObject/UObjectHash.h"

#include "Kernel/MaterialAssetWriter.h"
#include "PerihelionGenerateLog.h"
#include "StageAssets.h"

// NOLINTBEGIN(misc-use-internal-linkage): the engine's macro instantiates its own template beside each pointer, which C++ allows only outside an anonymous namespace.

/**
 * A bulk data's identifier. The editor draws it at random when the bulk data first gets a payload
 * (`FEditorBulkData::UpdatePayloadImpl`) and offers no way to set it, so it is reached past its access, with the
 * engine's own means for it, as is everything of the engine's below that setting it takes.
 */
UE_DEFINE_PRIVATE_MEMBER_PTR(FGuid, PerihelionBulkDataId, UE::Serialization::FEditorBulkData, BulkDataId);

/**
 * Takes a bulk data out of the editor's registry, which knows
 * it by its identifier: called before the identifier changes.
 */
UE_DEFINE_PRIVATE_MEMBER_PTR(void(), PerihelionUnregisterBulkData, UE::Serialization::FEditorBulkData, Unregister);

/**
 * Puts a bulk data back into the registry under its new identifier, for the object that owns it.
 */
UE_DEFINE_PRIVATE_MEMBER_PTR(void(UObject*, const TCHAR*, bool), PerihelionRegisterBulkData, UE::Serialization::FEditorBulkData, Register);

/**
 * The bulk data of a texture's source image.
 */
UE_DEFINE_PRIVATE_MEMBER_PTR(UE::Serialization::FEditorBulkData, PerihelionTextureSourceBulkData, FTextureSource, BulkData);

/**
 * The bulk data of a mesh's description.
 */
UE_DEFINE_PRIVATE_MEMBER_PTR(UE::Serialization::FEditorBulkData, PerihelionMeshDescriptionBulkData, FMeshDescriptionBulkData, BulkData);

/**
 * The object that holds the description of a skeletal mesh's LOD.
 */
UE_DEFINE_PRIVATE_MEMBER_PTR(TObjectPtr<USkeletalMeshDescriptionBulkData>, PerihelionSkeletalMeshSourceBulkData, FSkeletalMeshSourceModel, MeshDescriptionBulkData);

/**
 * A skeleton's GUID, which keys the compatibility of the animations and mirror tables
 * made on it and the derived data of its animations, is drawn at random as the
 * skeleton is made and has no setter: it is reached past its access the same way.
 */
UE_DEFINE_PRIVATE_MEMBER_PTR(FGuid, PerihelionSkeletonGuid, USkeleton, Guid);

// NOLINTEND(misc-use-internal-linkage)

namespace Perihelion
{
	namespace
	{
		/**
		 * The flags of an asset that lives in its own package and is saved with it.
		 */
		constexpr EObjectFlags AssetFlags = RF_Public | RF_Standalone;

		/**
		 * Sets a GUID property of an object, whatever its access.
		 */
		void SetGuid(UObject& Object, const UClass& Owner, const TCHAR* Property, const FGuid& Value)
		{
			const FStructProperty* const Field = CastFieldChecked<FStructProperty>(Owner.FindPropertyByName(Property));
			*Field->ContainerPtrToValuePtr<FGuid>(&Object) = Value;
		}

		/**
		 * Sets a GUID property of an object, whatever its access, to a
		 * value derived from the object's path and the property's name.
		 */
		void SetStableGuid(UObject& Object, const UClass& Owner, const TCHAR* Property)
		{
			SetGuid(Object, Owner, Property, FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/%s"), *Object.GetPathName(), Property)));
		}

		/**
		 * A skeleton's bones as text, each its name, its parent and
		 * its reference pose: what the skeleton's GUID stands for.
		 */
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

		/**
		 * Whether a property is content for `ContentGuid`: saved, and not a GUID, which is an identity.
		 */
		bool IsContent(const FProperty& Property)
		{
			const FStructProperty* const Struct = CastField<FStructProperty>(&Property);

			return !Property.HasAnyPropertyFlags(CPF_Transient | CPF_DuplicateTransient) && (Struct == nullptr || Struct->Struct != TBaseStructure<FGuid>::Get()) && !Property.IsA<FDelegateProperty>() && !Property.IsA<FMulticastDelegateProperty>();
		}

		/**
		 * A value's text for `ContentGuid`: a struct's content fields, an array's elements in order, a map's or a set's
		 * sorted, an object of the content by its place and any other by its path.
		 */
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

		/**
		 * The engine's base of the objects that sign their state with a GUID (a movie scene, its tracks and sections),
		 * found by its path, since the editor module does not link its module.
		 */
		const UClass& SignedObjectClass()
		{
			const UClass* const Class = FindObject<UClass>(nullptr, TEXT("/Script/MovieScene.MovieSceneSignedObject"));
			checkf(Class, TEXT("The engine has no class /Script/MovieScene.MovieSceneSignedObject, whose signatures an animation sequence's keys carry."));

			return *Class;
		}

		/**
		 * Gives an asset's bulk data an identifier its owner's path and a name derive,
		 * re-registered under it; bulk data without a payload has none to give.
		 */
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

		/**
		 * A place inside an asset that holds a GUID.
		 */
		struct FGuidHolder
		{
			/**
			 * The path that names the place: the object's, then the property's.
			 */
			FString Where;

			/**
			 * The GUID there, which is written in place.
			 */
			FGuid* Guid = nullptr;
		};

		/**
		 * Calls `Found` for every GUID a value of a property holds, through structs, arrays
		 * and the values of maps (a map's or a set's keys are left alone, since changing
		 * them would unhash them), and `Referenced` for every object it points at.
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

		/**
		 * `VisitGuids` over every property of an object.
		 */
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
		 * Gives every GUID an asset and the objects inside it hold (their reflected properties and their
		 * graph pins' ids) a value derived from where it is first held, in the order of those paths, and
		 * the same value wherever the old one recurs, so references between them hold. A GUID that an
		 * object outside the asset's package holds too (the version of an engine script a node calls)
		 * belongs to that object and is kept; `Seeded` gives some GUIDs their values up front.
		 */
		void StabiliseGuidsWithin(UObject& Root, TMap<FGuid, FGuid> Seeded)
		{
			const UPackage* const Package = Root.GetPackage();
			TArray<UObject*> Objects = {&Root};
			GetObjectsWithOuter(&Root, Objects, EGetObjectsFlags::IncludeNestedObjects);
			Objects.Sort([](const UObject& Left, const UObject& Right) {
				return Left.GetPathName() < Right.GetPathName();
			});

			TArray<FGuidHolder> Holders;
			TSet<FGuid> Foreign;
			TSet<UObject*> ForeignObjects;

			/**
			 * Notes a place of the asset's own that holds a GUID.
			 */
			const auto Hold = [&Holders](const FString& Where, FGuid& Guid) {
				Holders.Add({Where, &Guid});
			};

			/**
			 * Notes a GUID an object outside the package holds.
			 */
			const auto Remember = [&Foreign](const FString&, FGuid& Guid) {
				Foreign.Add(Guid);
			};

			/**
			 * Follows no reference onward from an object outside the package.
			 */
			const auto Ignore = [](UObject*) {};

			/**
			 * Notes the GUIDs of an object the asset points at outside its package, once per object.
			 */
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
		 * A Niagara system draws a GUID at random for each emitter handle, script version, graph
		 * node, pin and variable as it is made, and hashes them into the keys of its compiled data,
		 * so a step stabilises a system before compiling it. Each handle's id derives from the
		 * system's path and the handle's name, and its id name follows its id, as Niagara names it.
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

		/**
		 * A static mesh's source models each keep their description in bulk data.
		 */
		void StabiliseStaticMesh(UStaticMesh& Mesh)
		{
			for (int32 Model = 0; Model < Mesh.GetNumSourceModels(); ++Model)
			{
				if (FMeshDescriptionBulkData* const Source = Mesh.GetSourceModel(Model).GetMeshDescriptionBulkData())
				{
					SetStableBulkDataId(Source->*PerihelionMeshDescriptionBulkData, Mesh, *FString::Printf(TEXT("SourceModel%d"), Model));
				}
			}
		}

		/**
		 * A sound keeps its samples in bulk data, and the engine finds what it compressed of them under a GUID that is
		 * drawn at random with every change: it derives from the path and the samples.
		 */
		void StabiliseSound(USoundWave& Wave)
		{
			const FSharedBuffer Samples = Wave.RawData.GetPayload().Get();
			Wave.CompressedDataGuid = FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/CompressedData/%s"), *Wave.GetPathName(), *LexToString(FIoHash::HashBuffer(Samples.GetView()))));
			SetStableBulkDataId(Wave.RawData.RawData, Wave, TEXT("RawData"));
		}

		/**
		 * A skeletal mesh's source bulk data, as a static mesh's: an identity in the editor's
		 * bulk data registry, while the mesh's derived data keys on the payload's hash.
		 */
		void StabiliseSkeletalMesh(USkeletalMesh& Mesh)
		{
			for (int32 Model = 0; Model < Mesh.GetNumSourceModels(); ++Model)
			{
				if (USkeletalMeshDescriptionBulkData* const Source = Mesh.GetSourceModel(Model).*PerihelionSkeletalMeshSourceBulkData)
				{
					SetStableBulkDataId(Source->GetBulkData().*PerihelionMeshDescriptionBulkData, Mesh, *FString::Printf(TEXT("SourceModel%d"), Model));
				}
			}
		}

		/**
		 * An animation sequence keeps its keys in a movie scene whose objects each sign their
		 * state with a GUID drawn at random at every change. A signature stands for the state
		 * it signs (the engine can be set to key a sequence's derived data by it), so each
		 * derives from its object's path and the content GUID the engine hashes from the keys.
		 */
		void StabiliseSequence(const UAnimSequence& Sequence)
		{
			const FString Keys = Sequence.GetDataModel()->GenerateGuid().ToString();
			const UClass& Signed = SignedObjectClass();

			ForEachObjectWithOuter(&Sequence, [&Keys, &Signed](UObject* const Inner) {
				if (Inner->IsA(&Signed))
				{
					SetGuid(*Inner, Signed, TEXT("Signature"), FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/Signature/%s"), *Inner->GetPathName(), *Keys)));
				}
			}, EGetObjectsFlags::IncludeNestedObjects);
		}

		/**
		 * An actor of a map draws a GUID at random for itself and for each of its lights, and a seed for its instances.
		 */
		void StabiliseActor(AActor& Actor)
		{
			SetStableGuid(Actor, *AActor::StaticClass(), TEXT("ActorGuid"));

			// A material instance an actor's part makes as it is built (the haze's) is
			// saved with the map, its lighting key drawn at random like an asset's.
			ForEachObjectWithOuter(&Actor, [](UObject* const Inner) {
				if (UMaterialInterface* const Material = Cast<UMaterialInterface>(Inner))
				{
					SetStableGuid(*Material, *UMaterialInterface::StaticClass(), TEXT("LightingGuid"));
				}
			}, EGetObjectsFlags::IncludeNestedObjects);

			for (ULightComponentBase* const Light : TInlineComponentArray<ULightComponentBase*>(&Actor))
			{
				SetStableGuid(*Light, *ULightComponentBase::StaticClass(), TEXT("LightGuid"));
				SetStableGuid(*Light, *ULightComponentBase::StaticClass(), TEXT("OriginalLightGuid"));
			}

			// The save draws a seed at random for a component without one, and draws again for one equal to the hash of
			// its path, so the seed derives from the path another way.
			for (UInstancedStaticMeshComponent* const Instances : TInlineComponentArray<UInstancedStaticMeshComponent*>(&Actor))
			{
				const FGuid Seed = FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/InstancingRandomSeed"), *Instances->GetPathName()));
				Instances->InstancingRandomSeed = static_cast<int32>(Seed.A | 1u);
			}
		}
	}

	FGeneratorContext::FGeneratorContext() = default;

	FGeneratorContext::~FGeneratorContext()
	{
		FCoreUObjectDelegates::OnEndLoadPackage.Remove(PackageLoads);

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
			StabiliseStaticMesh(*Mesh);
		}

		if (USkeletalMesh* const Mesh = Cast<USkeletalMesh>(&Asset))
		{
			StabiliseSkeletalMesh(*Mesh);
		}

		// A skeleton's GUID keys its animations' derived data and tells them and its mirror tables whether its bones
		// changed since they were made: it derives from the path and the bones.
		if (USkeleton* const Skeleton = Cast<USkeleton>(&Asset))
		{
			Skeleton->*PerihelionSkeletonGuid = StableGuid(FString::Printf(TEXT("%s/Guid/%s"), *Skeleton->GetPathName(), *BoneHierarchy(Skeleton->GetReferenceSkeleton())));
		}

		if (const UAnimSequence* const Sequence = Cast<UAnimSequence>(&Asset))
		{
			StabiliseSequence(*Sequence);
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

		if (USoundWave* const Wave = Cast<USoundWave>(&Asset))
		{
			StabiliseSound(*Wave);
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
				if (Actor)
				{
					StabiliseActor(*Actor);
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

	void FGeneratorContext::BeginStep(const FString& Name)
	{
		Step = Name;
		LoadedFromContent.Reset();

		// The run keeps every asset it writes in memory until it ends (`Assets`), so what a step reads of the run's own
		// is found there: a load is of a file an earlier run left.
		PackageLoads = FCoreUObjectDelegates::OnEndLoadPackage.AddLambda([this](const FEndLoadPackageContext& Loaded) {
			for (const UPackage* const Package : Loaded.LoadedPackages)
			{
				if (const FString PackageName = Package->GetName(); PackageName.StartsWith(TEXT("/Game/")))
				{
					LoadedFromContent.AddUnique(PackageName);
				}
			}
		});
	}

	TValueOrError<void, FString> FGeneratorContext::EndStep()
	{
		FCoreUObjectDelegates::OnEndLoadPackage.Remove(PackageLoads);
		PackageLoads.Reset();
		const FString Ended = MoveTemp(Step);
		Step.Reset();

		if (LoadedFromContent.IsEmpty())
		{
			return MakeValue();
		}

		const FString Packages = FString::Join(LoadedFromContent, TEXT(", "));
		const TCHAR* const Them = LoadedFromContent.Num() == 1 ? TEXT("it") : TEXT("them");
		const TCHAR* const Steps = LoadedFromContent.Num() == 1 ? TEXT("the step that writes") : TEXT("the steps that write");

		return MakeError(FString::Printf(TEXT("The step %s read %s, which no step of this run wrote: name %s %s among %s's needs (PERIHELION_GENERATOR_STEP)."), *Ended, *Packages, Steps, Them, *Ended));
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

		// A commandlet renders nothing, so the engine compiles no material while the Generator
		// runs: every material is compiled here, for the stage's platform, before any asset is
		// saved, so a step that fails leaves `Content/` as the earlier run wrote it.
		TArray<UMaterialInterface*> Materials;

		for (const TStrongObjectPtr<UObject>& Asset : Unsaved)
		{
			if (UMaterialInterface* const Material = Cast<UMaterialInterface>(Asset.Get()))
			{
				Materials.Add(Material);
			}
		}

		if (TValueOrError<void, FString> Compiled = MaterialAssetWriter::Compile(Materials); Compiled.HasError())
		{
			return Compiled;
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

	TValueOrError<void, FString> FGeneratorContext::RecordSaved(const TCHAR* const Folder) const
	{
		TSet<FString> Recorded = ReadManifest(Folder);
		Recorded.Append(SavedBelow(Folder));

		return WriteList(ManifestOf(Folder), Recorded);
	}

	TValueOrError<void, FString> FGeneratorContext::WriteSavedList(const FString& File) const
	{
		return WriteList(File, SavedBelow(TEXT("/Game")));
	}

	FString FGeneratorContext::ManifestOf(const TCHAR* const Folder)
	{
		return DiskFolderOf(Folder) + TEXT(".manifest");
	}

	TValueOrError<void, FString> FGeneratorContext::RemoveUnsaved(const TCHAR* const Folder) const
	{
		const TSet<FString> Saved = SavedBelow(Folder);
		TArray<FString> Stale = ReadManifest(Folder).Difference(Saved).Array();
		Stale.Sort();

		for (const FString& Path : Stale)
		{
			const FString File = DiskFolderOf(Folder) + Path;

			if (!IFileManager::Get().FileExists(*File))
			{
				continue;
			}

			if (!IFileManager::Get().Delete(*File, false, true, true))
			{
				return MakeError(FString::Printf(TEXT("The run could not delete %s, which an earlier run wrote and this one does not."), *File));
			}

			UE_LOGFMT(LogPerihelionGenerate, Display, "Deleted {File}, which an earlier run wrote and this run does not", File);
		}

		return WriteList(ManifestOf(Folder), Saved);
	}

	FString FGeneratorContext::DiskFolderOf(const TCHAR* const Folder)
	{
		return FPaths::ConvertRelativePathToFull(FPackageName::LongPackageNameToFilename(FString(Folder) + TEXT("/")));
	}

	TSet<FString> FGeneratorContext::SavedBelow(const TCHAR* const Folder) const
	{
		const FString DiskFolder = DiskFolderOf(Folder);
		TSet<FString> Below;

		for (const FString& File : SavedFiles)
		{
			if (File.StartsWith(DiskFolder))
			{
				Below.Add(File.RightChop(DiskFolder.Len()));
			}
		}

		return Below;
	}

	TSet<FString> FGeneratorContext::ReadManifest(const TCHAR* const Folder)
	{
		TArray<FString> Lines;
		FFileHelper::LoadFileToStringArray(Lines, *ManifestOf(Folder));
		TSet<FString> Recorded;

		// A line names a file below the folder or nothing: one that starts at the root, climbs out of the folder or is
		// not a path at all is passed over, so no edit of the manifest can reach past the folder.
		for (const FString& Line : Lines)
		{
			TArray<FString> Parts;
			Line.ParseIntoArray(Parts, TEXT("/"), false);

			const bool bIsBelow = !Parts.IsEmpty() && !Line.Contains(TEXT("\\")) && !Line.Contains(TEXT(":")) && !Parts.ContainsByPredicate([](const FString& Part) {
				return Part.IsEmpty() || Part == TEXT(".") || Part == TEXT("..");
			});

			if (bIsBelow)
			{
				Recorded.Add(Line);
			}
		}

		return Recorded;
	}

	TValueOrError<void, FString> FGeneratorContext::WriteList(const FString& File, const TSet<FString>& Paths)
	{
		TArray<FString> Lines = Paths.Array();
		Lines.Sort();
		FString Text;

		for (const FString& Line : Lines)
		{
			Text += Line + TEXT("\n");
		}

		if (!FFileHelper::SaveStringToFile(Text, *File, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM))
		{
			return MakeError(FString::Printf(TEXT("The run could not write %s, which lists the files it saved."), *File));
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

		// A map's registry tags carry the time it is saved at (`DateModified`): the run writes the date the engine
		// itself gives a save that must not depend on time, the earliest there is.
		const FDelegateHandle DateModified = FWorldDelegates::GetAssetTagsWithContext.AddLambda([](const UWorld*, FAssetRegistryTagsContext Tags) {
			Tags.AddTag(UObject::FAssetRegistryTag(TEXT("DateModified"), FDateTime::MinValue().ToString(), UObject::FAssetRegistryTag::TT_Chronological, UObject::FAssetRegistryTag::TD_Date));
		});
		ON_SCOPE_EXIT
		{
			FWorldDelegates::GetAssetTagsWithContext.Remove(DateModified);
		};

		// The engine refuses to save a new package over a file it has not loaded: the earlier
		// run's file gives way only now, once its replacement is ready to be written.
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
