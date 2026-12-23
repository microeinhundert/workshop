#include "Misc/AutomationTest.h"

#include "Components/InstancedStaticMeshComponent.h"
#include "Engine/Engine.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "HAL/IConsoleManager.h"
#include "NiagaraComponent.h"
#include "StaticMeshResources.h"

#include "Crowd/PosedMeshComponent.h"
#include "HallLayout.h"
#include "LaserBeams.h"
#include "Light/LightReachCheck.h"
#include "Light/LightStops.h"
#include "LightReach.h"
#include "PerihelionCrowd.h"
#include "PerihelionFixtures.h"
#include "PerihelionStage.h"
#include "PropsLayout.h"
#include "RigLayout.h"
#include "Score.h"
#include "StageSpace.h"
#include "VenueLayout.h"

#if WITH_DEV_AUTOMATION_TESTS && WITH_EDITOR

namespace
{

	/**
	 * What the lights' reaches rest on without a graphics card: the rays a light asks for, their room in the texture,
	 * what counts as solid, and what is said where nothing is traced.
	 */
	BEGIN_DEFINE_SPEC(FLightReachSpec, "Perihelion.LightReach", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
	/**
	 * The world the stage stands in while a test runs.
	 */
	UWorld* World = nullptr;

	/**
	 * The stage, built from the Generator's meshes.
	 */
	APerihelionStage* Stage = nullptr;

	/**
	 * Plays the world's frames, as far as the stage and what waits for a frame's end go.
	 */
	void PlayFrames(const int32 Frames)
	{
		for (int32 Frame = 0; Frame < Frames; ++Frame)
		{
			Stage->Tick(1.0f / 60.0f);
			FWorldDelegates::OnWorldPostActorTick.Broadcast(World, LEVELTICK_All, 1.0f / 60.0f);
		}
	}

	/**
	 * Where every head's body stands, in its component's frame.
	 */
	static TArray<FTransform> HeadsOf(APerihelionStage& Shown)
	{
		TArray<FTransform> Heads;

		if (const UInstancedStaticMeshComponent* const Bodies = FindObjectFast<UInstancedStaticMeshComponent>(&Shown, TEXT("FixtureHeads")))
		{
			Heads.SetNum(Bodies->GetInstanceCount());

			for (int32 Head = 0; Head < Heads.Num(); ++Head)
			{
				Bodies->GetInstanceTransform(Head, Heads[Head]);
			}
		}

		return Heads;
	}

	/**
	 * How far a projector's light runs before it may end on anything, metres: a rigger hangs a projector where nothing
	 * stands in front of its window.
	 */
	static constexpr double ClearWay = 3.0;

	/**
	 * What ends a projector's light inside its clear way over the show.
	 */
	struct FNearEnds
	{
		/**
		 * How many stretches of light it draws at the moments looked at.
		 */
		int32 Stretches = 0;

		/**
		 * How many of them end inside the clear way, by an edge or by their middle.
		 */
		int32 Near = 0;

		/**
		 * The first of those, in words.
		 */
		FString First;
	};

	/**
	 * Adds what a held moment of the show has every projector's light end on inside its clear way, by the rays the
	 * lasers ask for and the stage's triangles as they stand in it.
	 */
	void AddNearEnds(const double Seconds, const TArrayView<FNearEnds> Projectors)
	{
		using namespace Perihelion;

		FPerihelionTransport Transport;
		Transport.Seconds = Seconds;
		Transport.bIsPlaying = false;
		Stage->SetTransport(Transport);
		Stage->Tick(1.0f / 60.0f);
		const FLightStops Stops(*Stage);

		for (const FLightRays& Rays : Stage->Reaches().Asked())
		{
			if (!Rays.PassedOver.Component.IsValid() || Rays.PassedOver.Component->GetFName() != PropsLayout::LaserProjectorsPiece)
			{
				continue;
			}

			FNearEnds& Projector = Projectors[Rays.PassedOver.Instance];
			++Projector.Stretches;

			for (const int32 Ray : {0, Rays.Size.X / 2, Rays.Size.X - 1})
			{
				if (const TOptional<FLightStop> Stop = Stops.First(Rays.Start, Rays.Direction(FIntPoint(Ray, 0)), ClearWay, Rays.PassedOver))
				{
					Projector.First = Projector.Near > 0 ? Projector.First : FString::Printf(TEXT("the first at %.1f s, after %.2f m on %s"), Seconds, Stop->Distance, *Stop->Piece.Component->GetName());
					++Projector.Near;
					break;
				}
			}
		}
	}

	END_DEFINE_SPEC(FLightReachSpec)

	void FLightReachSpec::Define()
	{
		using namespace Perihelion;

		Describe(TEXT("A light's rays"), [this]() {
			It(TEXT("fan out evenly from the first texel of its rectangle to the last"), [this]() {
				const FVector Left = FVector(-0.1, 0.2, 1.0).GetSafeNormal();
				const FVector Right = FVector(0.1, 0.2, 1.0).GetSafeNormal();
				const FVector Higher = FVector(-0.1, 0.4, 1.0).GetSafeNormal();
				const FLightRays Rays = {.Size = FIntPoint(5, 3), .First = Left, .Across = Right - Left, .Up = Higher - Left};
				TestTrue(TEXT("The first"), Rays.Direction(FIntPoint(0, 0)).Equals(Left, 1e-9));
				TestTrue(TEXT("The last of its row"), Rays.Direction(FIntPoint(4, 0)).Equals(Right, 1e-9));
				TestTrue(TEXT("The last of its column"), Rays.Direction(FIntPoint(0, 2)).Equals(Higher, 1e-9));
				TestTrue(TEXT("The row's middle"), Rays.Direction(FIntPoint(2, 0)).Equals(FVector(0.0, 0.2, 1.0).GetSafeNormal(), 1e-9));
			});

			It(TEXT("is one ray where its rectangle is one texel"), [this]() {
				const FLightRays Rays = {.First = FVector::ZAxisVector, .Across = FVector::XAxisVector, .Up = FVector::YAxisVector};
				TestTrue(TEXT("Its direction"), Rays.Direction(FIntPoint::ZeroValue).Equals(FVector::ZAxisVector, 1e-9));
			});
		});

		Describe(TEXT("The reach texture"), [this]() {
			It(TEXT("has room for a run of every stretch the lasers can draw, and below them a tile for every moving head"), [this]() {
				using namespace LightReachLayout;
				TestTrue(TEXT("The lasers' runs end above the heads' tiles"), ReachWidth / LaserSamples * HeadRows >= LaserProjectorCount * LaserBeams::MaximumStretches);
				TestTrue(TEXT("The heads' tiles end in the texture"), ReachWidth / HeadSamples * ((ReachHeight - HeadRows) / HeadSamples) >= RigLayout::Fixtures().Num());
				TestTrue(TEXT("Nothing met is farther than the hall is long"), NothingMet > 10.0 * 100.0 * VenueLayout::HallLength);
			});
		});

		Describe(TEXT("A frame whose rays are not traced"), [this]() {
			It(TEXT("is named in one line, once"), [this]() {
				FLightReachWatch Watch;
				TestFalse(TEXT("No rays, none traced"), Watch.Observe(false, false).IsSet());
				TestFalse(TEXT("Rays traced"), Watch.Observe(true, true).IsSet());
				TestTrue(TEXT("Rays, none traced"), Watch.Observe(true, false).Get(FString()).Contains(TEXT("r.RayTracing")));
				TestFalse(TEXT("The frame after"), Watch.Observe(true, false).IsSet());
			});
		});

		Describe(TEXT("What stops light"), [this]() {
			BeforeEach([this]() {
				World = UWorld::CreateWorld(EWorldType::Game, false, TEXT("LightReachSpec"));
				GEngine->CreateNewWorldContext(EWorldType::Game).SetCurrentWorld(World);
				Stage = World->SpawnActor<APerihelionStage>();
				Stage->Tick(1.0f / 60.0f);
			});

			AfterEach([this]() {
				GEngine->DestroyWorldContext(World);
				World->DestroyWorld(false);
				World = nullptr;
				Stage = nullptr;
			});

			It(TEXT("is the hall, the rig, the heads and the screens, and none of the light the stage draws as meshes"), [this]() {
				const TArray<FString> Names = FLightStops(*Stage).Components();

				for (const TCHAR* const Solid :
					{TEXT("SM_Hall"), TEXT("SM_MainTruss"), TEXT("SM_OuterWall"), TEXT("SM_UpperTierBay"), TEXT("SM_Drape_0"), TEXT("SM_Screens"), TEXT("SM_PaCabinet"), TEXT("FixtureHeads"), TEXT("FixtureYokes"), TEXT("FixtureBases"), TEXT("LaserProjectors")})
				{
					TestTrue(Solid, Names.Contains(Solid));
				}

				for (const TCHAR* const Light : {TEXT("LaserBeams"), TEXT("FixtureBeams")})
				{
					TestFalse(Light, Names.Contains(Light));
				}
			});

			It(TEXT("is no flame, fog or spark of an effect device, whose particles the engine would put into its ray-traced scene"), [this]() {
				int32 Devices = 0;

				for (const UNiagaraComponent* const Device : TInlineComponentArray<UNiagaraComponent*>(Stage))
				{
					++Devices;
					TestFalse(FString::Printf(TEXT("%s in ray tracing"), *Device->GetName()), Device->bVisibleInRayTracing != 0);
				}

				TestTrue(TEXT("Devices"), Devices > 0);
			});

			It(TEXT("has no masked material, whose holes would stop light too: a new one is decided, not passed over"), [this]() {
				TestEqual(TEXT("Masked materials"), FString::Join(FLightStops(*Stage).MaskedMaterials(), TEXT(", ")), FString());
			});

			It(TEXT("leaves the crowd out, whose shadows on the light nobody asked for"), [this]() {
				// The people themselves stand only in a world that renders; the switch says what they are made as.
				const IConsoleVariable* const Switch = IConsoleManager::Get().FindConsoleVariable(TEXT("Perihelion.Crowd.RayTracing"));

				if (TestNotNull(TEXT("The crowd's switch"), Switch))
				{
					TestEqual(TEXT("In ray tracing"), Switch->GetInt(), 0);
				}
			});

			It(TEXT("is a posed body's skin in the pose it stands in: a metre aside where its root bone is"), [this]() {
				const UPerihelionCrowd* const Crowd = LoadObject<UPerihelionCrowd>(nullptr, *FString::Printf(TEXT("%s.%s"), *CrowdAssets::Path(CrowdAssets::Crowd), CrowdAssets::Crowd), nullptr, LOAD_NoWarn | LOAD_Quiet);

				if (!TestNotNull(TEXT("The crowd (run `npm run unreal:generate`)"), Crowd) || !TestTrue(TEXT("Its first body (run `npm run unreal:generate`)"), !Crowd->Bodies.IsEmpty() && Crowd->Bodies[0].PhoneMesh))
				{
					return;
				}

				// Its feet 5 m over the audience, where nothing else is.
				UPerihelionPosedMeshComponent* const Body = NewObject<UPerihelionPosedMeshComponent>(Stage, TEXT("Posed"));
				Body->SetSkinnedAssetAndUpdate(Crowd->Bodies[0].PhoneMesh);
				Body->SetWorldLocation(StageSpace::Position(FVector(0.0, 5.0, 20.0)));
				Body->bVisibleInRayTracing = true;
				Body->RegisterComponentWithWorld(World);

				/**
				 * Where a ray from 10 m before the body ends, at the height of its hips and so far across.
				 */
				const auto StopAt = [this](const double X) {
					return FLightStops(*Stage).First(FVector(X, 6.0, 30.0), -FVector::ZAxisVector, 12.0);
				};

				const TOptional<FLightStop> AtRest = StopAt(0.0);

				if (TestTrue(TEXT("It stops light at rest"), AtRest.IsSet()))
				{
					TestEqual(TEXT("By its skin, metres"), AtRest->Distance, 10.0, 0.4);
					TestEqual(TEXT("And is named"), AtRest->Piece.Component->GetName(), FString(TEXT("Posed")));
				}

				TestFalse(TEXT("Nothing a metre beside it"), StopAt(1.0).IsSet());
				Body->BoneSpaceTransforms[0].AddToTranslation(FVector(0.0, StageSpace::CentimetresPerMetre, 0.0));
				Body->ShowPose();
				TestFalse(TEXT("Nothing where it stood"), StopAt(0.0).IsSet());
				TestTrue(TEXT("It stops light where it stands"), StopAt(1.0).IsSet());
				Body->bVisibleInRayTracing = false;
				TestFalse(TEXT("And none once it is out of the ray-traced scene"), StopAt(1.0).IsSet());
			});

			It(TEXT("is no truss's tube drawn to the graphics card as one sliver of its whole length, which it measures decimetres wrong"), [this]() {
				int32 Trusses = 0;

				for (const UStaticMeshComponent* const Component : TInlineComponentArray<UStaticMeshComponent*>(Stage))
				{
					const UStaticMesh* const Mesh = Component->GetStaticMesh();

					if (!Mesh || !Mesh->GetName().StartsWith(TEXT("SM_Truss")))
					{
						continue;
					}

					const FStaticMeshRayTracingProxy* const Copy = Mesh->GetRenderData() ? Mesh->GetRenderData()->RayTracingProxy : nullptr;

					if (!TestNotNull(FString::Printf(TEXT("%s's copy for ray tracing (run `npm run unreal:generate`)"), *Mesh->GetName()), Copy) ||
						!TestTrue(FString::Printf(TEXT("%s's copy has triangles (run `npm run unreal:generate`)"), *Mesh->GetName()), !Copy->LODs.IsEmpty() && Copy->LODs[0].IndexBuffer && Copy->LODs[0].VertexBuffers))
					{
						continue;
					}

					const FPositionVertexBuffer& Points = Copy->LODs[0].VertexBuffers->PositionVertexBuffer;
					TArray<uint32> Indices;
					Copy->LODs[0].IndexBuffer->GetCopy(Indices);
					double Longest = 0.0;

					for (int32 Corner = 0; Corner + 2 < Indices.Num(); Corner += 3)
					{
						for (int32 Edge = 0; Edge < 3; ++Edge)
						{
							Longest = FMath::Max(Longest, static_cast<double>(FVector3f::Dist(Points.VertexPosition(Indices[Corner + Edge]), Points.VertexPosition(Indices[Corner + (Edge + 1) % 3]))));
						}
					}

					++Trusses;
					TestTrue(FString::Printf(TEXT("%s's longest triangle, %.1f m"), *Mesh->GetName(), Longest / StageSpace::CentimetresPerMetre), Longest > 0.0 && Longest < 5.0 * StageSpace::CentimetresPerMetre);
				}

				TestTrue(TEXT("Trusses"), Trusses > 8);
			});

			It(TEXT("is no piece of the hall drawn to it so either: no triangle of one over 9 m long is under 5 cm wide"), [this]() {
				TSet<const UStaticMesh*> Seen;

				for (const UStaticMeshComponent* const Component : TInlineComponentArray<UStaticMeshComponent*>(Stage))
				{
					const UStaticMesh* const Mesh = Component->bVisibleInRayTracing ? Component->GetStaticMesh() : nullptr;
					const FStaticMeshRayTracingProxy* const Copy = Mesh && Mesh->GetRenderData() ? Mesh->GetRenderData()->RayTracingProxy : nullptr;
					const bool bIsHalls = Mesh && HallLayout::Pieces().ContainsByPredicate([Mesh](const HallLayout::FPiece& Piece) {
						return Piece.Mesh == Mesh->GetName();
					});

					if (!bIsHalls || Seen.Contains(Mesh) || !Copy || Copy->LODs.IsEmpty() || !Copy->LODs[0].IndexBuffer || !Copy->LODs[0].VertexBuffers)
					{
						continue;
					}

					Seen.Add(Mesh);
					const FPositionVertexBuffer& Points = Copy->LODs[0].VertexBuffers->PositionVertexBuffer;
					TArray<uint32> Indices;
					Copy->LODs[0].IndexBuffer->GetCopy(Indices);
					double Longest = 0.0;

					for (int32 Corner = 0; Corner + 2 < Indices.Num(); Corner += 3)
					{
						const FVector One(Points.VertexPosition(Indices[Corner]));
						const FVector Two(Points.VertexPosition(Indices[Corner + 1]));
						const FVector Three(Points.VertexPosition(Indices[Corner + 2]));
						const double Edge = FMath::Max3(FVector::Dist(One, Two), FVector::Dist(Two, Three), FVector::Dist(Three, One));
						const double Width = FVector::CrossProduct(Two - One, Three - One).Size() / FMath::Max(Edge, UE_DOUBLE_SMALL_NUMBER);

						if (Width < 0.05 * StageSpace::CentimetresPerMetre)
						{
							Longest = FMath::Max(Longest, Edge);
						}
					}

					TestTrue(FString::Printf(TEXT("%s's longest sliver, %.1f m"), *Mesh->GetName(), Longest / StageSpace::CentimetresPerMetre), Longest < 9.0 * StageSpace::CentimetresPerMetre);
				}

				TestTrue(TEXT("Copies"), Seen.Num() > 20);
			});

			It(TEXT("is told apart, ray by ray, from reaches that miss it or end beside it"), [this]() {
				const FLightStops Stops(*Stage);
				// A fan over the back wall, from the hall's middle.
				const FVector Left = FVector(-0.1, 0.0, 1.0).GetSafeNormal();
				const FLightRays Fan = {.Texel = FIntPoint(64, 3), .Size = FIntPoint(LightReachLayout::LaserSamples, 1), .Start = FVector(2.0, 21.0, 60.0), .First = Left, .Across = FVector(0.1, 0.0, 1.0).GetSafeNormal() - Left};
				TArray<float> Reaches;
				Reaches.Init(LightReachLayout::NothingMet, LightReachLayout::ReachWidth * LightReachLayout::ReachHeight);
				const int32 First = Fan.Texel.Y * LightReachLayout::ReachWidth + Fan.Texel.X;

				for (int32 Ray = 0; Ray < Fan.Size.X; ++Ray)
				{
					const TOptional<FLightStop> Stop = Stops.First(Fan.Start, Fan.Direction(FIntPoint(Ray, 0)), 100.0);
					Reaches[First + Ray] = Stop ? static_cast<float>(100.0 * Stop->Distance) : LightReachLayout::NothingMet;
				}

				const LightReachCheck::FFindings Alike = LightReachCheck::Compare(MakeArrayView(&Fan, 1), Reaches, Stops);
				TestEqual(TEXT("Rays"), Alike.Rays, Fan.Size.X);
				TestEqual(TEXT("The same where they are the same"), Alike.Same, Fan.Size.X);

				// Twenty centimetres off, as rays from a start beside theirs would end, one that runs through the wall,
				// and one that stops two metres before it, in the air.
				Reaches[First] += 20.0f;
				Reaches[First + 1] = LightReachLayout::NothingMet;
				Reaches[First + 2] -= 200.0f;
				const LightReachCheck::FFindings Parted = LightReachCheck::Compare(MakeArrayView(&Fan, 1), Reaches, Stops);
				TestEqual(TEXT("Apart"), Parted.Apart, 3);
				TestEqual(TEXT("Named"), Parted.Named.Num(), 3);
				TestTrue(TEXT("By what the ray should have ended on"), Parted.Named.Num() > 0 && Parted.Named[0].Contains(TEXT("SM_OuterWall")));
			});

			It(TEXT("is what stands past where the light begins, its reach measured from where the ray starts"), [this]() {
				const FLightStops Stops(*Stage);
				// From behind the back wall, as a beam's apex may lie behind what its head hangs on, to the front.
				const FVector Start(2.0, 21.0, VenueLayout::BackWall + 1.0);
				const FLightRays Beam = {.Start = Start, .First = -FVector::ZAxisVector, .Begins = 3.0};
				const TOptional<FLightStop> Stop = Stops.First(Start - 3.0 * FVector::ZAxisVector, -FVector::ZAxisVector, 200.0);
				TArray<float> Reaches;
				Reaches.Init(LightReachLayout::NothingMet, LightReachLayout::ReachWidth * LightReachLayout::ReachHeight);

				if (TestTrue(TEXT("Something is met past the wall"), Stop.IsSet()))
				{
					Reaches[0] = static_cast<float>(100.0 * (3.0 + Stop->Distance));
					TestEqual(TEXT("The same as from where it begins"), LightReachCheck::Compare(MakeArrayView(&Beam, 1), Reaches, Stops).Same, 1);
				}
			});

			It(TEXT("stands nowhere in the first 3 m of any projector's light, at every half second of the show"), [this]() {
				TArray<FNearEnds> Projectors;
				Projectors.SetNum(LaserProjectorCount);

				for (int32 Half = 0; Half < FMath::FloorToInt32(2.0 * Score::LoopSeconds); ++Half)
				{
					AddNearEnds(0.5 * Half, Projectors);
				}

				for (int32 Index = 0; Index < Projectors.Num(); ++Index)
				{
					const FNearEnds& Projector = Projectors[Index];
					TestTrue(FString::Printf(TEXT("Projector %d is lit in the show"), Index), Projector.Stretches > 0);
					TestEqual(FString::Printf(TEXT("Of %d stretches of projector %d's light those that end within 3 m (%s)"), Projector.Stretches, Index, *Projector.First), Projector.Near, 0);
				}
			});

			It(TEXT("may be passed by a ray that grazes its edge and ends far behind it, never by one through its middle"), [this]() {
				const FLightStops Stops(*Stage);
				// Past the front hang bar's lower front chord, 72 mm across, beside the battens and down into the hall:
				// what lies tens of metres behind it is met at a slant, so a ray beside this one ends decimetres from
				// where this one does.
				const FVector Chord(31.3, 20.38, 1.88);
				const FVector Along = FVector(0.0, -0.3, 1.0).GetSafeNormal();
				const FVector Across = FVector::CrossProduct(FVector::XAxisVector, Along).GetSafeNormal();

				for (const TPair<const TCHAR*, double>& Case : {MakeTuple(TEXT("5 mm inside its edge"), 0.031), MakeTuple(TEXT("through its middle"), 0.0)})
				{
					const FLightRays Ray = {.Texel = FIntPoint(5, 2), .Start = Chord + Case.Value * Across - 1.2 * Along, .First = Along};
					const TOptional<FLightStop> OnChord = Stops.First(Ray.Start, Along, 100.0);

					if (!TestTrue(TEXT("The chord is met"), OnChord.IsSet() && OnChord->Distance < 1.3))
					{
						return;
					}

					const TOptional<FLightStop> Behind = Stops.First(Ray.Start, Along, 100.0, OnChord->Piece);
					TestTrue(TEXT("What lies behind is far"), Behind.IsSet() && Behind->Distance > 20.0);
					AddInfo(FString::Printf(TEXT("Behind the chord the ray ends after %.2f m on %s"), Behind.Get(FLightStop()).Distance, Behind ? *Behind->Piece.Component->GetName() : TEXT("nothing")));
					TArray<float> Reaches;
					Reaches.Init(LightReachLayout::NothingMet, LightReachLayout::ReachWidth * LightReachLayout::ReachHeight);
					Reaches[Ray.Texel.Y * LightReachLayout::ReachWidth + Ray.Texel.X] = static_cast<float>(100.0 * Behind.Get(FLightStop()).Distance);
					const LightReachCheck::FFindings Found = LightReachCheck::Compare(MakeArrayView(&Ray, 1), Reaches, Stops);
					TestEqual(FString::Printf(TEXT("Grazing, %s"), Case.Key), Found.Grazing, Case.Value > 0.0 ? 1 : 0);
					TestEqual(FString::Printf(TEXT("Apart, %s"), Case.Key), Found.Apart, Case.Value > 0.0 ? 0 : 1);
				}
			});

			It(TEXT("may be met at an edge the ray passes by a hair, behind another it grazed on its way"), [this]() {
				const FLightStops Stops(*Stage);
				// 5 mm inside the edge of the front hang bar's lower rear chord, then 5 mm over the front one's.
				const FVector Rear(31.3, 20.38 + 0.031, 1.32);
				const FVector Front(31.3, 20.38 + 0.041, 1.88);
				const FVector Along = (Front - Rear).GetSafeNormal();
				const FLightRays Ray = {.Texel = FIntPoint(5, 2), .Start = Rear - 1.2 * Along, .First = Along};
				const double ToFront = (Front - Ray.Start).Size();
				TestEqual(TEXT("The triangles stop it at the rear chord, metres"), Stops.First(Ray.Start, Along, 100.0).Get(FLightStop()).Distance, 1.2, 0.05);
				TestFalse(TEXT("They let it pass the front one"), Stops.First(Front - 0.1 * Along, Along, 0.2).IsSet());
				TArray<float> Reaches;
				Reaches.Init(static_cast<float>(100.0 * ToFront), LightReachLayout::ReachWidth * LightReachLayout::ReachHeight);
				const LightReachCheck::FFindings Found = LightReachCheck::Compare(MakeArrayView(&Ray, 1), Reaches, Stops);
				TestEqual(TEXT("Grazing"), Found.Grazing, 1);
				TestEqual(TEXT("Apart"), Found.Apart, 0);
			});

			It(TEXT("is compared at a moment the show is held at, so the same rays are compared each time"), [this]() {
				GEngine->Exec(World, TEXT("Perihelion.LightReach.Compare Crane 32.98"));
				Stage->Tick(1.0f / 60.0f);
				TestEqual(TEXT("The moment, seconds"), Stage->GetState().Seconds, 32.98, 1e-9);
				TestEqual(TEXT("The View"), Stage->GetState().View, EPerihelionView::Crane);

				const TArray<FTransform> Before = HeadsOf(*Stage);

				for (int32 Frame = 0; Frame < 30; ++Frame)
				{
					Stage->Tick(1.0f / 60.0f);
				}

				const TArray<FTransform> After = HeadsOf(*Stage);
				int32 Moved = 0;

				for (int32 Head = 0; Head < Before.Num(); ++Head)
				{
					Moved += Before[Head].Equals(After[Head], 0.0) ? 0 : 1;
				}

				TestTrue(TEXT("Heads"), Before.Num() > 400);
				TestEqual(TEXT("The moment half a second later, seconds"), Stage->GetState().Seconds, 32.98, 1e-9);
				TestEqual(TEXT("Heads that moved on"), Moved, 0);
			});

			It(TEXT("is compared moment by moment, each once the one before has its answer, however long a frame takes"), [this]() {
				// With every head held dark at the desk only the lasers ask: none at 16.9 s, so nothing has to come
				// back from the graphics card, and some at 32.98 s, where a run without one never gets its answer.
				FPerihelionFixtures Dark;

				for (int32 Index = 0; Index < FixtureCount; ++Index)
				{
					FPerihelionFixture& Head = Dark.Fixtures.AddDefaulted_GetRef();
					Head.Id = Index;
					Head.Parameters.Dimmer = 0.0;
				}

				Stage->SetFixtures(Dark);
				GEngine->Exec(World, TEXT("Perihelion.LightReach.Compare Crane 16.9 Floor 32.98 Hall 40"));
				PlayFrames(1);
				TestEqual(TEXT("The first moment, seconds"), Stage->GetState().Seconds, 16.9, 1e-9);
				PlayFrames(5);
				TestEqual(TEXT("The second, once the first is compared, seconds"), Stage->GetState().Seconds, 32.98, 1e-9);
				TestEqual(TEXT("Its View"), Stage->GetState().View, EPerihelionView::Floor);
				PlayFrames(60);
				TestEqual(TEXT("Still the second, whose answer is not there, seconds"), Stage->GetState().Seconds, 32.98, 1e-9);
				PlayFrames(300);
				TestEqual(TEXT("The third, once the second is given up, seconds"), Stage->GetState().Seconds, 40.0, 1e-9);
			});

			It(TEXT("stops a ray on the back wall where the drawings have it, and passes over a piece it is told to"), [this]() {
				const FLightStops Stops(*Stage);
				const FVector Start(2.0, 21.0, 60.0);
				const TOptional<FLightStop> Wall = Stops.First(Start, FVector::ZAxisVector, 100.0);

				if (TestTrue(TEXT("Something is met"), Wall.IsSet()))
				{
					TestEqual(TEXT("The back wall, metres"), Wall->Distance, VenueLayout::HallEnd - Start.Z, 0.05);
					TestEqual(TEXT("It is the outer wall's"), Wall->Piece.Component->GetName(), FString(TEXT("SM_OuterWall")));
					TestFalse(TEXT("Met again where it is passed over"), Stops.First(Start, FVector::ZAxisVector, 100.0, Wall->Piece).IsSet());
				}
			});
		});
	}
}

#endif
