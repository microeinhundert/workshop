#include "Crowd/PersonLife.h"

#include "Containers/HashTable.h"
#include "ReferenceSkeleton.h"

namespace Perihelion::PersonLife
{
	namespace
	{
		/**
		 * How far the upper lid turns to close an open eye, degrees.
		 */
		constexpr double LidTurn = 41.0;

		/**
		 * How far the jaw drops in a shout, degrees.
		 */
		constexpr double JawTurn = 17.0;

		/**
		 * How long the eyes take to jump to what they look at, seconds.
		 */
		constexpr double EyeJump = 0.06;

		/**
		 * How long the head takes to follow them.
		 */
		constexpr double HeadTurn = 0.55;

		/**
		 * How long a person looks at one thing on average, seconds.
		 */
		constexpr double GlanceSeconds = 3.6;

		/**
		 * How long lies between two blinks on average, seconds: seventeen a minute, a person at rest.
		 */
		constexpr double BlinkSeconds = 3.5;

		/**
		 * How long a blink lasts, seconds.
		 */
		constexpr double BlinkLasts = 0.24;

		/**
		 * A draw of 0 to 1 that a person always gives for a place in a series.
		 */
		double Draw(const int32 Person, const int32 Series, const int32 Place)
		{
			const uint32 Mixed = HashCombineFast(HashCombineFast(MurmurFinalize32(static_cast<uint32>(Person) + 0x9E37u), MurmurFinalize32(static_cast<uint32>(Series) * 7919u + 11u)), MurmurFinalize32(static_cast<uint32>(Place) + 104729u));

			return static_cast<double>(MurmurFinalize32(Mixed) & 0xFFFFFFu) / static_cast<double>(0x1000000);
		}

		/**
		 * The place in a series of spans of an average length that a moment falls in, the bounds between them drawn per
		 * person, and how long ago its span began, seconds.
		 */
		TPair<int32, double> SpanAt(const int32 Person, const int32 Series, const double Seconds, const double Length)
		{
			const double Shifted = Seconds + Length * (4.0 + Draw(Person, Series, -1));
			const int32 Even = FMath::FloorToInt32(Shifted / Length);

			/**
			 * When a span begins: at its even place, moved by up to two fifths of a span.
			 */
			const auto Begins = [&](const int32 Place) {
				return (Place + 0.8 * (Draw(Person, Series + 1, Place) - 0.5)) * Length;
			};

			int32 Place = Even;

			if (Shifted < Begins(Even))
			{
				Place = Even - 1;
			}
			else if (Shifted >= Begins(Even + 1))
			{
				Place = Even + 1;
			}

			return {Place, Shifted - Begins(Place)};
		}

		/**
		 * A direction to look in, degrees from the way the body faces: to the left and down.
		 */
		struct FAim
		{
			/**
			 * How far to the left.
			 */
			double Yaw = 0.0;

			/**
			 * How far down.
			 */
			double Pitch = 0.0;
		};

		/**
		 * What a person looks at in a glance: the stage above all, the light over it, a neighbour's face, or the floor
		 * and a phone.
		 */
		FAim Glance(const int32 Person, const int32 Place, const double StageYaw, const double Excitement)
		{
			const double What = Draw(Person, 30, Place);
			const double Aside = 2.0 * Draw(Person, 31, Place) - 1.0;
			const double Rise = Draw(Person, 32, Place);
			const double OnStage = FMath::Lerp(0.66, 0.84, Excitement);

			if (What < OnStage)
			{
				return {StageYaw + 9.0 * Aside, -7.0 - 13.0 * Rise};
			}

			if (What < OnStage + 0.1)
			{
				return {StageYaw + 22.0 * Aside, -20.0 - 12.0 * Rise};
			}

			if (What < OnStage + 0.22 - 0.1 * Excitement)
			{
				return {FMath::Sign(Aside) * FMath::Lerp(38.0, 64.0, FMath::Abs(Aside)), 2.0 + 7.0 * Rise};
			}

			return {StageYaw + 14.0 * Aside, 12.0 + 14.0 * Rise};
		}

		/**
		 * An aim between two, eased.
		 */
		FAim Between(const FAim& From, const FAim& To, const double Share)
		{
			const double Eased = FMath::SmoothStep(0.0, 1.0, Share);

			return {FMath::Lerp(From.Yaw, To.Yaw, Eased), FMath::Lerp(From.Pitch, To.Pitch, Eased)};
		}
	}

	FMoment At(const int32 Person, const double ShowSeconds, const double StageYaw, const double Excitement)
	{
		const double Toward = FMath::Clamp(StageYaw, -45.0, 45.0);
		const auto [Place, Since] = SpanAt(Person, 1, ShowSeconds, GlanceSeconds * FMath::Lerp(0.75, 1.35, Draw(Person, 0, 0)));
		const FAim Before = Glance(Person, Place - 1, Toward, Excitement);
		const FAim Now = Glance(Person, Place, Toward, Excitement);
		const FAim Gaze = Between(Before, Now, Since / EyeJump);
		// The head sets off a tenth of a second after the eyes and goes most of the way; the eyes do the rest.
		const FAim Headed = Between(Before, Now, (Since - 0.1) / HeadTurn);
		const double Follows = FMath::Lerp(0.62, 0.88, Draw(Person, 0, 1));

		FMoment Moment;
		Moment.HeadYaw = FMath::Clamp(Follows * Headed.Yaw, -HeadReach, HeadReach);
		Moment.HeadPitch = Follows * Headed.Pitch;
		Moment.HeadRoll = 5.0 * (Draw(Person, 0, 2) - 0.5) + 2.5 * FMath::Sin(ShowSeconds * FMath::Lerp(0.35, 0.8, Draw(Person, 0, 3)) + UE_DOUBLE_TWO_PI * Draw(Person, 0, 4));

		// Between the glances the eyes jump about what they look at.
		const auto [Jump, JumpedSince] = SpanAt(Person, 5, ShowSeconds, 1.1);
		const FAim Strayed = Between({7.0 * (Draw(Person, 40, Jump - 1) - 0.5), 4.0 * (Draw(Person, 41, Jump - 1) - 0.5)}, {7.0 * (Draw(Person, 40, Jump) - 0.5), 4.0 * (Draw(Person, 41, Jump) - 0.5)}, JumpedSince / EyeJump);
		Moment.EyeYaw = FMath::Clamp(Gaze.Yaw + Strayed.Yaw - Moment.HeadYaw, -EyeReach, EyeReach);
		Moment.EyePitch = FMath::Clamp(Gaze.Pitch + Strayed.Pitch - Moment.HeadPitch, -0.6 * EyeReach, 0.7 * EyeReach);

		// A blink falls somewhere in each span, and with a wide jump of the eyes.
		const auto [Blink, BlinkSince] = SpanAt(Person, 9, ShowSeconds, BlinkSeconds);
		const double Into = BlinkSince / BlinkLasts;
		const double Shut = Into < 0.35 ? FMath::SmoothStep(0.0, 0.35, Into) : 1.0 - FMath::SmoothStep(0.45, 1.0, Into);
		// The upper lid rides with the eye, and some lids hang lower than others.
		Moment.Lids = FMath::Clamp(FMath::Max(Shut, 0.05 + 0.16 * Draw(Person, 0, 5) + 0.9 * Moment.EyePitch / LidTurn), -0.12, 1.0);

		const double Voice = FMath::Clamp(0.5 + 0.5 * FMath::Sin(ShowSeconds * FMath::Lerp(2.2, 4.4, Draw(Person, 0, 6)) + UE_DOUBLE_TWO_PI * Draw(Person, 0, 7)), 0.0, 1.0);
		const bool bShouts = Draw(Person, 50, Place) < 0.15 + 0.5 * Excitement;
		Moment.Jaw = (bShouts ? FMath::Square(FMath::Max(0.0, Excitement - 0.35) / 0.65) * (0.35 + 0.65 * Voice) : 0.0) + 0.05 * Draw(Person, 0, 8);
		Moment.Breath = FMath::Sin(UE_DOUBLE_TWO_PI * (ShowSeconds * FMath::Lerp(0.24, 0.42, Draw(Person, 0, 9)) + Draw(Person, 0, 10)));
		Moment.Lean = 1.6 * FMath::Sin(ShowSeconds * FMath::Lerp(0.3, 0.7, Draw(Person, 0, 11)) + UE_DOUBLE_TWO_PI * Draw(Person, 0, 12)) + 2.4 * (Draw(Person, 0, 13) - 0.5);

		return Moment;
	}

	FLaidOver::FLaidOver(const FReferenceSkeleton& Bones)
	{
		TArray<FQuat> Reference;

		for (int32 Bone = 0; Bone < Bones.GetNum(); ++Bone)
		{
			const int32 Parent = Bones.GetParentIndex(Bone);
			const FQuat Local = Bones.GetRefBonePose()[Bone].GetRotation();
			Reference.Add(Parent == INDEX_NONE ? Local : Reference[Parent] * Local);
		}

		/**
		 * A bone by its name.
		 */
		const auto Find = [&](const TCHAR* const Name) {
			const int32 Index = Bones.FindBoneIndex(Name);
			const int32 Parent = Index == INDEX_NONE ? INDEX_NONE : Bones.GetParentIndex(Index);

			return FBone{.Index = Index, .Body = Parent == INDEX_NONE ? FQuat::Identity : Reference[Parent].Inverse(), .Rest = Index == INDEX_NONE ? FQuat::Identity : Bones.GetRefBonePose()[Index].GetRotation()};
		};

		Waist = Find(TEXT("spine_02"));
		Chest = Find(TEXT("spine_04"));
		Neck = Find(TEXT("neck_01"));
		Head = Find(TEXT("head"));
		Jaw = Find(TEXT("jaw"));
		Eyes[0] = Find(TEXT("eye_l"));
		Eyes[1] = Find(TEXT("eye_r"));
		Lids[0] = Find(TEXT("lid_l"));
		Lids[1] = Find(TEXT("lid_r"));
	}

	void FLaidOver::Turn(const FBone& Bone, const FQuat& Turned, const TArrayView<FTransform> Local)
	{
		if (Bone.Index != INDEX_NONE)
		{
			Local[Bone.Index].SetRotation((Bone.Body * Turned * Bone.Body.Inverse() * Local[Bone.Index].GetRotation()).GetNormalized());
		}
	}

	void FLaidOver::Set(const FBone& Bone, const FQuat& Turned, const TArrayView<FTransform> Local)
	{
		if (Bone.Index != INDEX_NONE)
		{
			Local[Bone.Index].SetRotation((Bone.Body * Turned * Bone.Body.Inverse() * Bone.Rest).GetNormalized());
		}
	}

	void FLaidOver::Apply(const FMoment& Moment, const TArrayView<FTransform> Local) const
	{
		/**
		 * A turn about the body's axes: to its left, down and toward its left shoulder, degrees.
		 */
		const auto Turned = [](const double Yaw, const double Pitch, const double Roll) {
			return FQuat(FVector::ZAxisVector, FMath::DegreesToRadians(-Yaw)) * FQuat(FVector::XAxisVector, FMath::DegreesToRadians(-Pitch)) * FQuat(FVector::YAxisVector, FMath::DegreesToRadians(Roll));
		};

		Turn(Waist, Turned(0.0, 0.0, 0.5 * Moment.Lean), Local);
		Turn(Chest, Turned(0.12 * Moment.HeadYaw, -0.7 * Moment.Breath, 0.5 * Moment.Lean), Local);
		Turn(Neck, Turned(0.36 * Moment.HeadYaw, 0.35 * Moment.HeadPitch, 0.4 * Moment.HeadRoll), Local);
		Turn(Head, Turned(0.52 * Moment.HeadYaw, 0.65 * Moment.HeadPitch, 0.6 * Moment.HeadRoll), Local);
		Set(Jaw, Turned(0.0, JawTurn * Moment.Jaw, 0.0), Local);

		for (int32 Side = 0; Side < 2; ++Side)
		{
			Set(Eyes[Side], Turned(Moment.EyeYaw, Moment.EyePitch, 0.0), Local);
			Set(Lids[Side], Turned(0.0, LidTurn * Moment.Lids, 0.0), Local);
		}
	}
}
