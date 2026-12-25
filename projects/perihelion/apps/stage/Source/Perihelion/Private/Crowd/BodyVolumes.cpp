#include "Crowd/BodyVolumes.h"

#if WITH_EDITOR

#include "Engine/SkeletalMesh.h"
#include "Rendering/SkeletalMeshModel.h"
#include "Templates/Greater.h"

#include "PerihelionCrowd.h"

namespace Perihelion::BodyVolumes
{
	namespace
	{
		/**
		 * A vertex of the body's flesh or cloth: where it lies in the reference pose and the bone that holds it most.
		 */
		struct FPoint
		{
			/**
			 * Where it lies, centimetres.
			 */
			FVector At = FVector::ZeroVector;

			/**
			 * The bone.
			 */
			int32 Bone = 0;
		};

		/**
		 * The bones of a mesh, by name, in the reference pose.
		 */
		class FBones
		{
		public:
			/**
			 * The bones of a skeleton.
			 */
			explicit FBones(const FReferenceSkeleton& InSkeleton) : Skeleton(InSkeleton), Component(InSkeleton.GetRefBonePose())
			{
				for (int32 Bone = 1; Bone < Component.Num(); ++Bone)
				{
					Component[Bone] = Component[Bone] * Component[Skeleton.GetParentIndex(Bone)];
				}
			}

			/**
			 * A bone's index; the first one missing is remembered.
			 */
			int32 Find(const FString& Name)
			{
				const int32 Bone = Skeleton.FindBoneIndex(*Name);
				bIsWhole &= Bone != INDEX_NONE;

				return FMath::Max(Bone, 0);
			}

			/**
			 * Where a bone is.
			 */
			FVector Where(const int32 Bone) const
			{
				return Component[Bone].GetLocation();
			}

			/**
			 * The nearest of some bones a bone hangs from, itself counted, or `INDEX_NONE`.
			 */
			int32 Owner(int32 Bone, const TConstArrayView<int32> Among) const
			{
				while (Bone != INDEX_NONE && !Among.Contains(Bone))
				{
					Bone = Skeleton.GetParentIndex(Bone);
				}

				return Bone;
			}

			/**
			 * The skeleton.
			 */
			const FReferenceSkeleton& Skeleton;

			/**
			 * Each bone's transform in the mesh's space.
			 */
			TArray<FTransform> Component;

			/**
			 * Whether every bone asked for was there.
			 */
			bool bIsWhole = true;
		};

		/**
		 * The value a share of a list lies under; 0 for an empty one.
		 */
		double Quantile(TArray<double>& Values, const double Share)
		{
			if (Values.IsEmpty())
			{
				return 0.0;
			}

			Values.Sort();

			return Values[FMath::Clamp(FMath::RoundToInt32(Share * (Values.Num() - 1)), 0, Values.Num() - 1)];
		}

		/**
		 * The points of a mesh drawn in some of its slots.
		 */
		TArray<FPoint> PointsOf(const USkeletalMesh& Mesh, const TConstArrayView<FName> Slots)
		{
			TArray<FPoint> Points;

			for (const FSkelMeshSection& Section : Mesh.GetImportedModel()->LODModels[0].Sections)
			{
				if (!Slots.Contains(Mesh.GetMaterials()[Section.MaterialIndex].MaterialSlotName))
				{
					continue;
				}

				for (const FSoftSkinVertex& Vertex : Section.SoftVertices)
				{
					int32 Most = 0;

					for (int32 Influence = 1; Influence < MAX_TOTAL_INFLUENCES; ++Influence)
					{
						Most = Vertex.InfluenceWeights[Influence] > Vertex.InfluenceWeights[Most] ? Influence : Most;
					}

					Points.Add({.At = FVector(Vertex.Position), .Bone = Section.BoneMap[Vertex.InfluenceBones[Most]]});
				}
			}

			return Points;
		}

		/**
		 * Builds the bars of one mesh.
		 */
		class FFitter
		{
		public:
			/**
			 * Reads the mesh.
			 */
			explicit FFitter(const USkeletalMesh& Mesh) : Bones(Mesh.GetRefSkeleton()), Points(PointsOf(Mesh, {TEXT("Skin"), TEXT("Clothes")}))
			{
			}

			/**
			 * Every bar, a phone's in the right hand of who holds one, or none where the skeleton lacks a bone.
			 */
			TArray<FBodyVolume> Fit(const bool bHoldsPhone)
			{
				AddTrunk();
				AddHead();

				for (int32 Side = 0; Side < 2; ++Side)
				{
					const TCHAR* const Hand = Side == 0 ? TEXT("_l") : TEXT("_r");
					AddLimb(EBodyPart::UpperArm, Side, FString(TEXT("upperarm")) + Hand, FString(TEXT("lowerarm")) + Hand);
					AddLimb(EBodyPart::Forearm, Side, FString(TEXT("lowerarm")) + Hand, FString(TEXT("hand")) + Hand);

					if (bHoldsPhone && Side == 1)
					{
						AddHandWithPhone();
					}
					else
					{
						AddHand(Side, Hand);
					}

					AddLimb(EBodyPart::Leg, Side, FString(TEXT("thigh")) + Hand, FString(TEXT("calf")) + Hand);
					AddLimb(EBodyPart::Leg, Side, FString(TEXT("calf")) + Hand, FString(TEXT("foot")) + Hand);
					AddFoot(Side, Hand);
				}

				return Bones.bIsWhole ? MoveTemp(Volumes) : TArray<FBodyVolume>();
			}

		private:
			/**
			 * Adds a bar given in the mesh's space to the bone that carries it.
			 */
			void Add(const EBodyPart Part, const int32 Side, const int32 Bone, const FVector& Start, const FVector& End, const double StartRadius, const double EndRadius)
			{
				const FTransform& Carrier = Bones.Component[Bone];
				Volumes.Add({.Bone = Bone, .Part = Part, .Side = Side, .Start = Carrier.InverseTransformPosition(Start), .End = Carrier.InverseTransformPosition(End), .StartRadius = StartRadius, .EndRadius = EndRadius});
			}

			/**
			 * The flesh and the cloth round a stretch of a limb: where its middle lies off the bones' line, and how far
			 * out from there it goes.
			 */
			struct FRound
			{
				/**
				 * The middle, off the line.
				 */
				FVector Middle = FVector::ZeroVector;

				/**
				 * Half its thickness, two thirds of the skin and cloth inside it.
				 */
				double Radius = 1.0;
			};

			/**
			 * Measures a stretch of a limb from the points round it, given off the bones' line.
			 */
			static FRound Round(const TArray<FVector>& Off)
			{
				const FBox Around(Off);
				FRound Found{.Middle = Off.IsEmpty() ? FVector::ZeroVector : Around.GetCenter()};
				TArray<double> Out;

				for (const FVector& Each : Off)
				{
					Out.Add(FVector::Distance(Each, Found.Middle));
				}

				Found.Radius = FMath::Max(1.0, Quantile(Out, 0.66));

				return Found;
			}

			/**
			 * Adds a bar along a limb from one joint to the next, through the middle of the flesh or the sleeve round
			 * it near either.
			 */
			void AddLimb(const EBodyPart Part, const int32 Side, const FString& From, const FString& To)
			{
				const int32 Joint = Bones.Find(From);
				const int32 Next = Bones.Find(To);
				const FVector Start = Bones.Where(Joint);
				const FVector Way = Bones.Where(Next) - Start;
				TArray<FVector> Near;
				TArray<FVector> Far;

				for (const FPoint& Point : Points)
				{
					if (Bones.Owner(Point.Bone, {Joint, Next}) != Joint)
					{
						continue;
					}

					const double Share = FVector::DotProduct(Point.At - Start, Way) / Way.SizeSquared();
					const FVector Off = Point.At - Start - Way * Share;

					if (Share > 0.1 && Share < 0.4)
					{
						Near.Add(Off);
					}
					else if (Share > 0.6 && Share < 0.9)
					{
						Far.Add(Off);
					}
				}

				const FRound AtNear = Round(Near);
				const FRound AtFar = Round(Far);
				// Measured at a quarter and at three quarters of the way; a thigh widens no further into the hip.
				const double Slope = AtFar.Radius - AtNear.Radius;
				Add(Part, Side, Joint, Start + AtNear.Middle, Start + Way + AtFar.Middle, FMath::Max(0.7 * AtNear.Radius, AtNear.Radius - (Part == EBodyPart::Leg ? 0.0 : 0.4) * Slope), FMath::Max(0.7 * AtFar.Radius, AtFar.Radius + 0.4 * Slope));
			}

			/**
			 * Adds a hand: its two edges, the fingers on beyond them, and the thumb.
			 */
			void AddHand(const int32 Side, const FString& Hand)
			{
				const int32 Wrist = Bones.Find(TEXT("hand") + Hand);
				const FVector At = Bones.Where(Wrist);

				for (const TCHAR* const Finger : {TEXT("index"), TEXT("ring")})
				{
					const int32 Knuckle = Bones.Find(FString(Finger) + TEXT("_01") + Hand);
					const int32 Middle = Bones.Find(FString(Finger) + TEXT("_02") + Hand);
					const int32 Last = Bones.Find(FString(Finger) + TEXT("_03") + Hand);
					Add(EBodyPart::Hand, Side, Wrist, FMath::Lerp(At, Bones.Where(Knuckle), 0.25), Bones.Where(Knuckle), 2.0, 1.7);
					Add(EBodyPart::Hand, Side, Knuckle, Bones.Where(Knuckle), Bones.Where(Middle), 1.5, 1.4);
					Add(EBodyPart::Hand, Side, Middle, Bones.Where(Middle), Bones.Where(Last) + 0.8 * (Bones.Where(Last) - Bones.Where(Middle)), 1.4, 1.1);
				}

				const int32 Thumb = Bones.Find(TEXT("thumb_02") + Hand);
				const int32 Tip = Bones.Find(TEXT("thumb_03") + Hand);
				Add(EBodyPart::Hand, Side, Thumb, Bones.Where(Thumb), Bones.Where(Tip) + 0.7 * (Bones.Where(Tip) - Bones.Where(Thumb)), 1.3, 1.0);
			}

			/**
			 * Adds the right hand round the phone it holds, which it keeps to whatever the motion does with an empty
			 * hand's fingers (`PhoneGrip`): its two edges with the fingers behind the phone, the little finger and the
			 * thumb at its edges, and the phone, three bars side by side.
			 */
			void AddHandWithPhone()
			{
				const int32 Hand = Bones.Find(TEXT("hand_r"));
				const FVector At = Bones.Where(Hand);
				const FVector Index = Bones.Where(Bones.Find(TEXT("index_01_r")));
				const FVector Little = Bones.Where(Bones.Find(TEXT("pinky_01_r")));
				const FTransform Held = CrowdAssets::PhoneInHand(At, Bones.Where(Bones.Find(TEXT("middle_01_r"))), Index, Little);

				for (const FVector& Knuckle : {Index, Bones.Where(Bones.Find(TEXT("ring_01_r")))})
				{
					Add(EBodyPart::Hand, 1, Hand, FMath::Lerp(At, Knuckle, 0.25), Knuckle, 2.0, 1.7);
					Add(EBodyPart::Hand, 1, Hand, Knuckle, Knuckle + Held.TransformVectorNoScale(FVector(7.8, 0.0, 0.5)), 1.5, 1.1);
				}

				Add(EBodyPart::Hand, 1, Hand, Little, At + Held.TransformVectorNoScale(FVector(13.5, -5.6, 3.9)), 1.2, 1.0);
				Add(EBodyPart::Hand, 1, Hand, At + Held.TransformVectorNoScale(FVector(5.6, 4.4, 2.8)), At + Held.TransformVectorNoScale(FVector(9.6, 3.2, 5.2)), 1.3, 1.0);

				constexpr double Radius = 0.8;
				const double Reach = 0.5 * CrowdAssets::PhoneSize.X - Radius;

				for (const double Across : {-1.0, 0.0, 1.0})
				{
					const double Beside = Across * (0.5 * CrowdAssets::PhoneSize.Y - Radius);
					Add(EBodyPart::Phone, 1, Hand, Held.TransformPosition(FVector(-Reach, Beside, 0.0)), Held.TransformPosition(FVector(Reach, Beside, 0.0)), Radius, Radius);
				}
			}

			/**
			 * Adds a foot from its heel to its toes.
			 */
			void AddFoot(const int32 Side, const FString& Hand)
			{
				const int32 Ankle = Bones.Find(TEXT("foot") + Hand);
				const int32 Ball = Bones.Find(TEXT("ball") + Hand);
				const FVector Way = (Bones.Where(Ball) - Bones.Where(Ankle)) * FVector(1.0, 1.0, 0.0);
				Add(EBodyPart::Leg, Side, Ankle, FVector(Bones.Where(Ankle).X, Bones.Where(Ankle).Y, 4.5) - 0.2 * Way, FVector(Bones.Where(Ball).X, Bones.Where(Ball).Y, 3.6) + 0.35 * Way, 4.3, 3.6);
			}

			/**
			 * Adds the trunk: a bar across the body at each of a few heights, as thick as the body is deep there.
			 */
			void AddTrunk()
			{
				const int32 Pelvis = Bones.Find(TEXT("pelvis"));
				const int32 Shoulder = Bones.Find(TEXT("upperarm_l"));
				const double Hip = Bones.Where(Bones.Find(TEXT("thigh_l"))).Z;
				const double Top = Bones.Where(Shoulder).Z;
				TArray<int32> Spine = {Pelvis};

				for (const TCHAR* const Name : {TEXT("spine_01"), TEXT("spine_02"), TEXT("spine_03"), TEXT("spine_04"), TEXT("spine_05")})
				{
					Spine.Add(Bones.Find(Name));
				}

				TArray<int32> Carriers = Spine;
				Carriers.Append({Bones.Find(TEXT("clavicle_l")), Bones.Find(TEXT("clavicle_r")), Bones.Find(TEXT("upperarm_l")), Bones.Find(TEXT("upperarm_r")), Bones.Find(TEXT("neck_01")), Bones.Find(TEXT("thigh_l")), Bones.Find(TEXT("thigh_r"))});
				constexpr int32 Levels = 6;

				for (int32 Level = 0; Level < Levels; ++Level)
				{
					const double Height = FMath::Lerp(Hip - 2.0, Top - 1.0, static_cast<double>(Level) / (Levels - 1));
					TArray<double> Across;
					TArray<double> Along;

					for (const FPoint& Point : Points)
					{
						const int32 Owner = Bones.Owner(Point.Bone, Carriers);
						const bool bIsTrunk = Spine.Contains(Owner) || (Owner != INDEX_NONE && Carriers.Find(Owner) < Spine.Num() + 2);

						if (bIsTrunk && FMath::Abs(Point.At.Z - Height) < 3.5)
						{
							Across.Add(FMath::Abs(Point.At.X));

							if (FMath::Abs(Point.At.X) < 13.0)
							{
								Along.Add(Point.At.Y);
							}
						}
					}

					const double Back = Quantile(Along, 0.06);
					const double Front = Quantile(Along, 0.94);
					const double Radius = 0.5 * (Front - Back);
					const double HalfWidth = Level == Levels - 1 ? Bones.Where(Shoulder).X : Quantile(Across, 0.97);
					const FVector Middle(0.0, 0.5 * (Front + Back), Height);
					// The bone nearest under it bends it.
					int32 Carrier = Pelvis;

					for (const int32 Bone : Spine)
					{
						Carrier = Bones.Where(Bone).Z <= Height + 2.0 ? Bone : Carrier;
					}

					// A trunk is an oval: a deep bar through its middle, and a flatter one out to its flanks.
					const FVector Core(FMath::Max(0.5, 0.68 * FMath::Abs(HalfWidth) - Radius), 0.0, 0.0);
					const double Flank = FMath::Min(0.74 * Radius, 0.7 * FMath::Abs(HalfWidth));
					const FVector Out(FMath::Max(0.5, FMath::Abs(HalfWidth) - Flank), 0.0, 0.0);
					Add(EBodyPart::Trunk, INDEX_NONE, Carrier, Middle - Core, Middle + Core, Radius, Radius);
					Add(EBodyPart::Trunk, INDEX_NONE, Carrier, Middle - Out, Middle + Out, Flank, Flank);
				}
			}

			/**
			 * Adds the head: the skull from its back to the brow, the face down to the chin, and the neck.
			 */
			void AddHead()
			{
				const int32 Head = Bones.Find(TEXT("head"));
				const int32 Neck = Bones.Find(TEXT("neck_01"));
				TArray<double> Across;
				TArray<double> Along;
				TArray<double> Up;

				for (const FPoint& Point : Points)
				{
					if (Bones.Owner(Point.Bone, {Head}) == Head && Point.At.Z > Bones.Where(Head).Z + 4.0)
					{
						Across.Add(FMath::Abs(Point.At.X));
						Along.Add(Point.At.Y);
						Up.Add(Point.At.Z);
					}
				}

				const double Back = Quantile(Along, 0.01);
				// Without the nose.
				const double Front = Quantile(Along, 0.94);
				const double Crown = Quantile(Up, 0.995);
				const double Half = FMath::Min(Quantile(Across, 0.9), 8.2);
				const double Skull = FMath::Min(Half, 0.5 * (Front - Back) - 0.5);
				Add(EBodyPart::Head, INDEX_NONE, Head, FVector(0.0, Back + Skull, Crown - Skull - 1.0), FVector(0.0, Front - Skull, Crown - Skull - 0.5), Skull, Skull);
				Add(EBodyPart::Head, INDEX_NONE, Head, FVector(0.0, Front - 5.6, Crown - 10.0), FVector(0.0, Front - 4.6, Crown - 18.0), 5.6, 4.2);
				Add(EBodyPart::Head, INDEX_NONE, Neck, Bones.Where(Neck), Bones.Where(Head) + FVector(0.0, 0.0, 2.0), 5.8, 5.4);
			}

			/**
			 * The mesh's bones.
			 */
			FBones Bones;

			/**
			 * Its flesh and cloth.
			 */
			TArray<FPoint> Points;

			/**
			 * The bars so far.
			 */
			TArray<FBodyVolume> Volumes;
		};

		/**
		 * The bars of a mesh's hair, a layer above the other from where it ends to the crown, each as broad and as deep
		 * as the hair is there without what gives way (`BodyVolumes::HairGives`), the head inside it included; none for
		 * a bald head.
		 */
		TArray<FBodyVolume> HairOf(const USkeletalMesh& Mesh)
		{
			constexpr double LayerHeight = 5.0;
			constexpr int32 FewestPoints = 24;
			const TArray<FPoint> Points = PointsOf(Mesh, {TEXT("Hair"), TEXT("Locks")});
			const FBones Bones(Mesh.GetRefSkeleton());
			TArray<FBodyVolume> Volumes;
			TArray<double> Up;

			for (const FPoint& Point : Points)
			{
				Up.Add(Point.At.Z);
			}

			// Without the loosest strands.
			const double Ends = Quantile(Up, 0.02);
			const double Crown = Quantile(Up, 0.98);

			for (int32 Layer = 0; Layer * LayerHeight < Crown - Ends; ++Layer)
			{
				const double Foot = Ends + Layer * LayerHeight;
				TArray<double> Across;
				TArray<double> Along;
				TMap<int32, int32> Carriers;

				for (const FPoint& Point : Points)
				{
					if (Point.At.Z >= Foot && Point.At.Z < Foot + LayerHeight)
					{
						Across.Add(Point.At.X);
						Along.Add(Point.At.Y);
						++Carriers.FindOrAdd(Point.Bone);
					}
				}

				if (Across.Num() < FewestPoints)
				{
					continue;
				}

				Carriers.ValueSort(TGreater<>());
				const FVector Least(Quantile(Across, 0.02), Quantile(Along, 0.02), 0.0);
				const FVector Most(Quantile(Across, 0.98), Quantile(Along, 0.98), 0.0);
				const FVector Half = 0.5 * (Most - Least);
				const double Thickness = FMath::Min3(Half.X, Half.Y, 0.5 * (Crown - Ends));
				// The middle of a thin tail holds too.
				const double Radius = FMath::Max(0.5, Thickness - BodyVolumes::HairGives);
				// A round bar stands out over its layer, so the first and the last are drawn in to where the hair ends.
				const FVector Middle = 0.5 * (Least + Most) + FVector(0.0, 0.0, FMath::Clamp(Foot + 0.5 * LayerHeight, Ends + Thickness, Crown - Thickness));
				const FVector Way = Half.X > Half.Y ? FVector(Half.X - Thickness, 0.0, 0.0) : FVector(0.0, Half.Y - Thickness, 0.0);
				const int32 Carrier = Carriers.begin()->Key;
				Volumes.Add({.Bone = Carrier,
					.Part = EBodyPart::Hair,
					.Side = INDEX_NONE,
					.Start = Bones.Component[Carrier].InverseTransformPosition(Middle - Way),
					.End = Bones.Component[Carrier].InverseTransformPosition(Middle + Way),
					.StartRadius = Radius,
					.EndRadius = Radius});
			}

			return Volumes;
		}

		/**
		 * The point of a bar's middle line nearest another point, 0 to 1 of its way.
		 */
		float Along(const FPosedVolume& Volume, const FVector3f& Point)
		{
			const FVector3f Way = Volume.End - Volume.Start;
			const float Length = Way.SizeSquared();

			return Length > UE_KINDA_SMALL_NUMBER ? FMath::Clamp(FVector3f::DotProduct(Point - Volume.Start, Way) / Length, 0.0f, 1.0f) : 0.0f;
		}
	}

	TArray<FBodyVolume> Of(const USkeletalMesh& Mesh, const bool bHoldsPhone)
	{
		TArray<FBodyVolume> Volumes = FFitter(Mesh).Fit(bHoldsPhone);
		Volumes.Append(HairOf(Mesh));

		return Volumes;
	}

	void Pose(const TConstArrayView<FBodyVolume> Volumes, const TConstArrayView<FTransform> Bones, const FTransform& Placement, const TArrayView<FPosedVolume> Out)
	{
		const FVector Scale = Placement.GetScale3D();
		const float Thicker = static_cast<float>(FMath::Pow(Scale.X * Scale.Y * Scale.Z, 1.0 / 3.0));

		for (int32 Index = 0; Index < Volumes.Num(); ++Index)
		{
			const FBodyVolume& Volume = Volumes[Index];
			const FTransform& Bone = Bones[Volume.Bone];
			Out[Index] = {.Start = FVector3f(Placement.TransformPosition(Bone.TransformPosition(Volume.Start))),
				.End = FVector3f(Placement.TransformPosition(Bone.TransformPosition(Volume.End))),
				.StartRadius = static_cast<float>(Volume.StartRadius) * Thicker,
				.EndRadius = static_cast<float>(Volume.EndRadius) * Thicker};
		}
	}

	FVolumeContact Contact(const FPosedVolume& First, const FPosedVolume& Second)
	{
		// The nearest points of two segments (Ericson, "Real-Time Collision Detection", 5.1.9).
		const FVector3f FirstWay = First.End - First.Start;
		const FVector3f SecondWay = Second.End - Second.Start;
		const FVector3f Between = First.Start - Second.Start;
		const float A = FirstWay.SizeSquared();
		const float E = SecondWay.SizeSquared();
		const float F = FVector3f::DotProduct(SecondWay, Between);
		const float C = FVector3f::DotProduct(FirstWay, Between);
		const float B = FVector3f::DotProduct(FirstWay, SecondWay);
		const float Denominator = A * E - B * B;
		float OnFirst = Denominator > 1e-4f ? FMath::Clamp((B * F - C * E) / Denominator, 0.0f, 1.0f) : 0.5f;
		float OnSecond = E > 1e-4f ? (B * OnFirst + F) / E : 0.0f;

		if (OnSecond < 0.0f || OnSecond > 1.0f)
		{
			OnSecond = FMath::Clamp(OnSecond, 0.0f, 1.0f);
			OnFirst = A > 1e-4f ? FMath::Clamp((B * OnSecond - C) / A, 0.0f, 1.0f) : 0.0f;
		}

		const FVector3f FirstPoint = First.Start + FirstWay * OnFirst;
		const FVector3f SecondPoint = Second.Start + SecondWay * OnSecond;
		const FVector3f Apart = FirstPoint - SecondPoint;
		const float Distance = Apart.Size();
		const float FirstRadius = FMath::Lerp(First.StartRadius, First.EndRadius, OnFirst);
		const float SecondRadius = FMath::Lerp(Second.StartRadius, Second.EndRadius, OnSecond);

		return {.Depth = FirstRadius + SecondRadius - Distance, .Where = FMath::Lerp(FirstPoint, SecondPoint, FirstRadius / (FirstRadius + SecondRadius)), .Away = Distance > UE_KINDA_SMALL_NUMBER ? Apart / Distance : FVector3f::UpVector};
	}

	double Distance(const FPosedVolume& Volume, const FVector3f& Point)
	{
		const float Share = Along(Volume, Point);

		return FVector3f::Distance(Point, FMath::Lerp(Volume.Start, Volume.End, Share)) - FMath::Lerp(Volume.StartRadius, Volume.EndRadius, Share);
	}
}

#endif
