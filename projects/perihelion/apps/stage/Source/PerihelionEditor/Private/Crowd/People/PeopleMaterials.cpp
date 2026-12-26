#include "Crowd/People/PeopleMaterials.h"

#include "Engine/SubsurfaceProfile.h"
#include "Engine/Texture2D.h"
#include "Materials/Material.h"

#include "Crowd/People/PeopleTextures.h"
#include "Kernel/GeneratorContext.h"
#include "Kernel/MaterialAssetWriter.h"
#include "PerihelionCrowd.h"
#include "ShowParameters.h"
#include "StageAssets.h"
#include "Surfaces/SurfaceTextures.h"

namespace Perihelion::PeopleMaterials
{
	namespace
	{
		/**
		 * How bright a phone's screen is, nits: a phone filming a dark hall, at about half its brightness.
		 */
		constexpr float ScreenNits = 350.0f;

		/**
		 * How much light hair scatters from strand to strand, which the engine's hair model reads in the metal's place:
		 * without it every hair but white is black beside its highlights.
		 */
		constexpr double HairScatter = 0.55;

		/**
		 * A noise of 0 to 1 over the pixels that differs from each to the next and from frame to frame (interleaved
		 * gradient noise).
		 */
		FGraphValue FrameNoise(FMaterialGraph& Graph)
		{
			return Graph.Custom(TEXT("CrowdNoise"), CMOT_Float1, TEXT(R"hlsl(
				const float2 Pixel = floor(Parameters.SvPosition.xy) + 5.588238 * View.StateFrameIndexMod8;

				return frac(52.9829189 * frac(dot(Pixel, float2(0.06711056, 0.00583715))));
			)hlsl"),
				{}, {});
		}

		/**
		 * A colour of a person's look, from its red on.
		 */
		FGraphValue LookColour(FMaterialGraph& Graph, const EPerihelionCrowdLook Red)
		{
			const int32 First = static_cast<int32>(Red);

			return Graph.Append(Graph.Append(Graph.CustomData(First), Graph.CustomData(First + 1)), Graph.CustomData(First + 2));
		}

		/**
		 * The colour of a person's hair as the hair model wants it: a strand's own, darker and richer than the head of
		 * hair the look names, since the model scatters its square root from strand to strand.
		 */
		FGraphValue HairColour(FMaterialGraph& Graph)
		{
			return Graph.Power(LookColour(Graph, EPerihelionCrowdLook::HairRed), 1.5) * 1.5;
		}

		/**
		 * How much of the light round a vertex reaches it, which the mesh keeps in its second layout's v.
		 */
		FGraphValue Openness(FMaterialGraph& Graph)
		{
			return Graph.TextureCoordinate(1).Y();
		}

		/**
		 * A texture the run has baked.
		 */
		TValueOrError<UTexture2D*, FString> Baked(FGeneratorContext& Context, const TCHAR* const Name)
		{
			UTexture2D* const Texture = Context.Find<UTexture2D>(StageAssets::TexturePath(Name));

			if (!Texture)
			{
				return MakeError(FString::Printf(TEXT("The people's materials need the texture %s, which the run cannot find."), Name));
			}

			return MakeValue(Texture);
		}

		/**
		 * The textures the materials sample.
		 */
		struct FTextures
		{
			/**
			 * The hair's strands.
			 */
			UTexture2D* Strands = nullptr;

			/**
			 * The skin's pores.
			 */
			UTexture2D* Pores = nullptr;

			/**
			 * The skin's blotches, grease and freckles.
			 */
			UTexture2D* Mottle = nullptr;

			/**
			 * The weave of cloth.
			 */
			UTexture2D* Weave = nullptr;
		};

		/**
		 * Skin: the person's tone, redder where blood shows and on the lips, darker under a beard's shadow and the
		 * hair, blotched and freckled as skin is; oily and matt by turns over its pores, the light scattering under it
		 * by the engine's subsurface profile.
		 */
		TValueOrError<void, FString> Skin(FMaterialGraph& Graph, const FTextures& Textures, USubsurfaceProfile& Profile)
		{
			Graph.GetMaterial().SubsurfaceProfile = &Profile;
			const FGraphValue Flush = Graph.TextureCoordinate(2).X();
			const FGraphValue Beard = Graph.TextureCoordinate(2).Y();
			const FGraphValue Lips = Graph.Saturate(Graph.TextureCoordinate(3).X());
			const FGraphValue Mouth = Graph.Saturate(Graph.TextureCoordinate(3).X() - 1.0);
			const FGraphValue Scalp = Graph.Saturate(Graph.TextureCoordinate(3).Y());
			const FGraphValue Painted = Graph.Saturate(Graph.TextureCoordinate(3).Y() - 1.0);
			const FGraphValue Open = Openness(Graph);
			const FGraphValue Metres = Graph.TextureCoordinate(0);
			const FGraphValue Mottle = Graph.Texture(TEXT("Mottle"), *Textures.Mottle, SAMPLERTYPE_LinearColor, Metres / PeopleTextures::MottleMetres);
			const FGraphValue Tone = LookColour(Graph, EPerihelionCrowdLook::SkinRed);
			const FGraphValue Hair = LookColour(Graph, EPerihelionCrowdLook::HairRed);
			const FGraphValue White = Graph.Constant(FLinearColor::White);

			FGraphValue Colour = Tone * (Mottle.Channel(TextureChannel::Red) * 0.34 + 0.83);
			Colour = Colour * Graph.Lerp(White, Graph.Constant(FLinearColor(0.82f, 0.66f, 0.55f)), Mottle.Channel(TextureChannel::Blue) * 0.2);
			Colour = Colour * Graph.Lerp(White, Graph.Constant(FLinearColor(1.08f, 0.78f, 0.74f)), Flush * 0.8);
			Colour = Graph.Lerp(Colour, Tone * Graph.Constant(FLinearColor(0.88f, 0.50f, 0.47f)), Lips * 0.85);
			Colour = Graph.Lerp(Colour, Hair * 0.7 + Tone * 0.22, Beard * 0.62);
			// The scalp shows the hair's shade through it, and is never paler than the skin beside it.
			Colour = Graph.Lerp(Colour, Graph.Min(Hair * 0.6 + Tone * 0.1, Tone * 0.72), Scalp * 0.88);
			Colour = Graph.Lerp(Colour, Hair * 0.8, Painted);
			Graph.Connect(MP_BaseColor, Colour * (Open * 0.5 + 0.5) * (1.0 - Mouth * 0.93));

			FGraphValue Roughness = Mottle.Channel(TextureChannel::Green) * 0.26 + 0.36 - Flush * 0.04;
			Roughness = Graph.Lerp(Roughness, Graph.Constant(0.33), Lips * 0.8);
			Graph.Connect(MP_Roughness, Graph.Lerp(Roughness, Graph.Constant(0.56), Graph.Max(Scalp, Beard) * 0.5));
			Graph.Connect(MP_Specular, Open * (1.0 - Mouth) * 0.36);
			Graph.Connect(MP_AmbientOcclusion, Open);

			const FGraphValue Relief = Graph.Texture(TEXT("Pores"), *Textures.Pores, SAMPLERTYPE_Normal, Metres / PeopleTextures::PoresMetres);
			Graph.Connect(MP_Normal, Relief);
			Graph.Connect(MP_Opacity, Graph.Constant(1.0));

			return MakeValue();
		}

		/**
		 * An eye: a white with a touch of blood toward its corners, an iris of fibres in a dark ring, a pupil wide in
		 * the dark hall, all under a wet cornea that mirrors the lights, shaded by the lids over it.
		 */
		TValueOrError<void, FString> Eyes(FMaterialGraph& Graph)
		{
			const TArray<TPair<FName, FGraphValue>> Inputs = {{TEXT("At"), Graph.TextureCoordinate(0)}, {TEXT("Tone"), LookColour(Graph, EPerihelionCrowdLook::SkinRed)}, {TEXT("Hair"), LookColour(Graph, EPerihelionCrowdLook::HairRed)}};
			// The iris is one of four colours, brown for all but the fairest: a draw the person's own colours give.
			const TCHAR* const Colour = TEXT(R"hlsl(
				const float FromPupil = length(At);
				const float Turn = atan2(At.y, At.x);
				const float Draw = frac(dot(Tone, float3(137.0, 71.0, 29.0)) + 53.0 * Hair.r);
				const float FairHair = step(0.05, Hair.r);
				const float Fair = saturate((Tone.g - 0.2) * 9.0) * lerp(0.3 + 0.7 * step(0.8, frac(Draw * 13.0)), 1.0, FairHair);
				const float3 Brown = lerp(float3(0.035, 0.016, 0.008), float3(0.12, 0.055, 0.02), Draw);
				float3 Pale = float3(0.16, 0.18, 0.19);

				if (Draw < 0.45)
				{
					Pale = float3(0.10, 0.17, 0.24);
				}
				else if (Draw < 0.75)
				{
					Pale = float3(0.12, 0.15, 0.08);
				}

				const float3 Iris = lerp(Brown, Pale, step(0.5, Fair* step(0.35, frac(Draw * 7.0))));
				const float Fibres = 0.62 + 0.38 * sin(Turn * 38.0 + 5.0 * sin(Turn * 11.0) + FromPupil * 7.0) * sin(Turn * 23.0 + 2.0);
				const float Ring = smoothstep(0.60, 0.50, FromPupil);
				const float3 Coloured = Iris * (0.55 + 0.9 * Fibres) * lerp(0.25, 1.0, Ring) * lerp(1.7, 1.0, smoothstep(0.24, 0.42, FromPupil));
				const float3 White = lerp(float3(0.44, 0.41, 0.375), float3(0.38, 0.22, 0.185), smoothstep(0.75, 1.35, abs(At.x)));
				const float3 Eye = lerp(Coloured, White, smoothstep(0.56, 0.63, FromPupil));

				return lerp(float3(0.002, 0.002, 0.002), Eye, smoothstep(0.24, 0.285, FromPupil));
			)hlsl");
			const FGraphValue Open = Openness(Graph);
			Graph.Connect(MP_BaseColor, Graph.Custom(TEXT("CrowdEye"), CMOT_Float3, Colour, Inputs, {}) * Open);
			Graph.Connect(MP_Roughness, Graph.Constant(0.07));
			Graph.Connect(MP_Specular, Open * 0.5);
			Graph.Connect(MP_AmbientOcclusion, Open);

			return MakeValue();
		}

		/**
		 * Hair: cards cut out to their strands, each strand a shade of its own, dark at the roots and under the outer
		 * locks, lit by the engine's hair model along the strands.
		 */
		TValueOrError<void, FString> Hair(FMaterialGraph& Graph, const FTextures& Textures)
		{
			const FGraphValue Strands = Graph.Texture(TEXT("Strands"), *Textures.Strands, SAMPLERTYPE_LinearColor, Graph.TextureCoordinate(0));
			const FGraphValue Open = Openness(Graph);
			const FGraphValue Shade = (Graph.TextureCoordinate(2).X() * 0.5 + 0.75) * (Strands.Channel(TextureChannel::Green) * 0.7 + 0.62) * (1.0 - Strands.Channel(TextureChannel::Blue) * 0.45);
			Graph.Connect(MP_BaseColor, HairColour(Graph) * Shade * (Open * 0.7 + 0.3) + 0.0006);
			Graph.Connect(MP_Metallic, Graph.Constant(HairScatter));
			// Where the texture's strands are finer than a pixel, as many of the pixels are cut out as the strands
			// leave bare, by a noise that changes each frame, which the image's temporal upscaling evens out into a
			// soft edge.
			Graph.Connect(MP_OpacityMask, Graph.Saturate(Strands.Channel(TextureChannel::Red) * 1.25) - FrameNoise(Graph) * 0.92 + 0.33);
			Graph.Connect(MP_Roughness, Graph.Constant(0.44));
			Graph.Connect(MP_Specular, Open * 0.26);
			Graph.Connect(MP_AmbientOcclusion, Open);
			// The hair model takes the strands' way in the normal's place: down the card, from root to tip.
			Graph.Connect(MP_Normal, Graph.Constant(FLinearColor(0.0f, 1.0f, 0.0f)));

			return MakeValue();
		}

		/**
		 * The hair of the crowd farther off, solid locks each of its own shade, lit as hair is.
		 */
		TValueOrError<void, FString> Locks(FMaterialGraph& Graph)
		{
			const FGraphValue Open = Openness(Graph);
			Graph.Connect(MP_BaseColor, HairColour(Graph) * (Graph.TextureCoordinate(2).X() * 0.7 + 0.55) * (Open * 0.7 + 0.3) + 0.0006);
			Graph.Connect(MP_Metallic, Graph.Constant(HairScatter));
			Graph.Connect(MP_Roughness, Graph.Constant(0.42));
			Graph.Connect(MP_Specular, Open * 0.4);
			Graph.Connect(MP_AmbientOcclusion, Open);
			Graph.Connect(MP_Normal, Graph.Constant(FLinearColor(0.0f, 1.0f, 0.0f)));

			return MakeValue();
		}

		/**
		 * Clothes, shoes, headwear, frames and phones: the region says which of the look's colours one wears and how it
		 * is finished; fabric has a weave and the fuzz that lights at its edge, by the engine's cloth model.
		 */
		TValueOrError<void, FString> Clothes(FMaterialGraph& Graph, const FTextures& Textures)
		{
			/**
			 * A region's number, for a text that tells the regions apart.
			 */
			const auto Region = [&Graph](const EPersonRegion Of) {
				return Graph.Constant(static_cast<double>(Of));
			};
			const FGraphValue Top = LookColour(Graph, EPerihelionCrowdLook::TopRed);
			const FGraphValue Bottom = LookColour(Graph, EPerihelionCrowdLook::BottomRed);
			/**
			 * One number of a person's look.
			 */
			const auto Look = [&Graph](const EPerihelionCrowdLook Of) {
				return Graph.CustomData(static_cast<int32>(Of));
			};
			// What a person wears beside their top and trousers is a draw their own colours give.
			const FGraphValue Draw = Graph.Frac((Look(EPerihelionCrowdLook::HairRed) + Look(EPerihelionCrowdLook::TopRed) * 3.1 + Look(EPerihelionCrowdLook::BottomRed) * 7.7) * 43.7);
			const FGraphValue Part = Graph.Floor(Graph.TextureCoordinate(1).X() * PersonRegionScale);
			const TArray<TPair<FName, FGraphValue>> Inputs = {
				{TEXT("Part"), Part},
				{TEXT("Trousers"), Region(EPersonRegion::Bottom)},
				{TEXT("Shoe"), Region(EPersonRegion::Shoes)},
				{TEXT("Hat"), Region(EPersonRegion::Headwear)},
				{TEXT("Plastic"), Region(EPersonRegion::Plastic)},
				{TEXT("Glass"), Region(EPersonRegion::PhoneScreen)},
				{TEXT("Top"), Top},
				{TEXT("Bottom"), Bottom},
				{TEXT("Draw"), Draw},
			};
			const FGraphValue Colour = Graph.Custom(TEXT("CrowdCloth"), CMOT_Float3, TEXT(R"hlsl(
				if (Part < Trousers - 0.5)
				{
					return Top;
				}

				if (Part < Trousers + 0.5)
				{
					return Bottom;
				}

				if (Part < Shoe + 0.5)
				{
					return lerp(float3(0.028, 0.027, 0.026), float3(0.55, 0.54, 0.52), step(0.72, Draw));
				}

				if (Part < Hat + 0.5)
				{
					if (Draw < 0.45)
					{
						return float3(0.024, 0.024, 0.026);
					}

					if (Draw < 0.65)
					{
						return float3(0.02, 0.027, 0.06);
					}

					return lerp(float3(0.11, 0.105, 0.1), Bottom, step(0.8, Draw));
				}

				return lerp(float3(0.018, 0.018, 0.02), float3(0.012, 0.012, 0.014), step(Plastic + 0.5, Part));
			)hlsl"),
				Inputs, {});
			// A choice between plain numbers would be made in double precision, which Metal has not.
			const FGraphValue Fabric = Graph.Custom(TEXT("CrowdFabric"), CMOT_Float1, TEXT("return float(Part < Shoe - 0.5 || (Part > Shoe + 0.5 && Part < Hat + 0.5));"), Inputs, {});
			const FGraphValue Roughness = Graph.Custom(TEXT("CrowdRoughness"), CMOT_Float1, TEXT(R"hlsl(
				if (Part < Shoe - 0.5)
				{
					return 0.86;
				}

				if (Part < Shoe + 0.5)
				{
					return 0.58;
				}

				if (Part < Hat + 0.5)
				{
					return 0.84;
				}

				if (Part < Plastic + 0.5)
				{
					return 0.24;
				}

				return lerp(0.08, 0.35, step(Glass + 0.5, Part));
			)hlsl"),
				Inputs, {});
			const FGraphValue Open = Openness(Graph);
			const FGraphValue Weave = Graph.Texture(TEXT("Weave"), *Textures.Weave, SAMPLERTYPE_Normal, Graph.TextureCoordinate(0) / SurfaceTextures::WeaveMetres);
			Graph.Connect(MP_BaseColor, Colour * (Open * 0.4 + 0.6));
			Graph.Connect(MP_Roughness, Roughness);
			Graph.Connect(MP_Specular, Graph.Lerp(Graph.Constant(0.5), Graph.Constant(0.28), Fabric));
			Graph.Connect(MP_CustomData0, Fabric * 0.75);
			Graph.Connect(MP_SubsurfaceColor, Colour * 0.6 + 0.012);
			Graph.Connect(MP_Normal, Graph.Lerp(Graph.Constant(FLinearColor(0.0f, 0.0f, 1.0f)), Weave, Fabric * 0.8));
			Graph.Connect(MP_AmbientOcclusion, Open);
			Graph.Connect(MP_EmissiveColor, Graph.Custom(TEXT("CrowdScreen"), CMOT_Float3, TEXT(R"hlsl(
				if (abs(Part - Glass) > 0.5 || Level <= 0.0)
				{
					return float3(0.0, 0.0, 0.0);
				}

				// What the phone films: the stage, a glowing wall in its own colour between dark sides, with beams in the act's
				// accent over it and a row of heads under it, with the shutter's button below.
				const float2 At = float2(Frame.y, 1.0 - Frame.x);
				const float Wall = smoothstep(0.42, 0.10, length((At - float2(0.5, 0.42)) * float2(1.0, 1.35)));
				const float Beams = pow(abs(sin(18.0 * atan2(At.x - 0.5, 0.75 - At.y))), 12.0) * smoothstep(0.75, 0.2, At.y) * 0.5;
				const float Heads = smoothstep(0.62, 0.64, At.y + 0.025 * sin(47.0 * At.x) + 0.018 * sin(89.0 * At.x + 1.0));
				const float3 Filmed = (Wall * lerp(Primary, float3(1.0, 1.0, 1.0), 0.55 * Wall) + Beams * Secondary) * (1.0 - Heads) + 0.012;
				const float3 Above = lerp(Filmed, float3(0.0, 0.0, 0.0), smoothstep(0.855, 0.86, At.y));
				const float Shutter = smoothstep(0.034, 0.028, length((At - float2(0.5, 0.93)) * float2(0.48, 1.0)));

				return Nits * Level * (Above + Shutter);
			)hlsl"),
												{{TEXT("Part"), Part}, {TEXT("Glass"), Region(EPersonRegion::PhoneScreen)}, {TEXT("Level"), Look(EPerihelionCrowdLook::ScreenLevel)}, {TEXT("Nits"), Graph.Constant(static_cast<double>(ScreenNits))},
													{TEXT("Frame"), Graph.TextureCoordinate(0)}, {TEXT("Primary"), Graph.ShowColour(ShowParameters::ScreenPrimary)}, {TEXT("Secondary"), Graph.ShowColour(ShowParameters::Secondary)}},
												{}));

			return MakeValue();
		}

		/**
		 * The lenses of glasses: clear, so only what they mirror is drawn, a sixth of their points dithered in, which
		 * the image's temporal upscaling evens out.
		 */
		TValueOrError<void, FString> Lenses(FMaterialGraph& Graph)
		{
			Graph.Connect(MP_BaseColor, Graph.Constant(FLinearColor(0.01f, 0.01f, 0.012f)));
			Graph.Connect(MP_Roughness, Graph.Constant(0.03));
			Graph.Connect(MP_Specular, Graph.Constant(0.9));
			Graph.Connect(MP_OpacityMask, Graph.Custom(TEXT("CrowdLens"), CMOT_Float1, TEXT("return step(Noise, 0.16);"), {{TEXT("Noise"), FrameNoise(Graph)}}, {}));

			return MakeValue();
		}
	}

	TValueOrError<TArray<UMaterialInterface*>, FString> Write(FGeneratorContext& Context)
	{
		for (const FTexturePattern& Pattern : PeopleTextures::Patterns())
		{
			if (TValueOrError<UTexture2D*, FString> Written = TextureBaker::Bake(Context, Pattern); Written.HasError())
			{
				return MakeError(Written.StealError());
			}
		}

		FTextures Textures;

		for (const TPair<const TCHAR*, UTexture2D**> Each : {TPair<const TCHAR*, UTexture2D**>(PeopleTextures::Strands, &Textures.Strands), TPair<const TCHAR*, UTexture2D**>(PeopleTextures::PoresRelief, &Textures.Pores),
				 TPair<const TCHAR*, UTexture2D**>(PeopleTextures::Mottle, &Textures.Mottle), TPair<const TCHAR*, UTexture2D**>(SurfaceTextures::WeaveRelief, &Textures.Weave)})
		{
			TValueOrError<UTexture2D*, FString> Found = Baked(Context, Each.Key);

			if (Found.HasError())
			{
				return MakeError(Found.StealError());
			}

			*Each.Value = Found.GetValue();
		}

		USubsurfaceProfile& Profile = Context.NewAsset<USubsurfaceProfile>(CrowdAssets::Path(TEXT("SSP_CrowdSkin")));
		Profile.Guid = FGeneratorContext::StableGuid(Profile.GetPathName());
		Profile.Settings.MeanFreePathDistance = 1.1f;
		Profile.Settings.Roughness0 = 0.8f;
		Profile.Settings.Roughness1 = 1.35f;
		Profile.Settings.LobeMix = 0.75f;

		const TArray<EMaterialUsage> Usages = {MATUSAGE_SkeletalMesh, MATUSAGE_InstancedSkinnedMesh, MATUSAGE_Nanite};
		const TArray<TValueOrError<UMaterial*, FString>> Written = {
			MaterialAssetWriter::WriteGraphMaterial(Context, TEXT("M_CrowdSkin"), {.ShadingModel = MSM_SubsurfaceProfile, .Usages = Usages},
				[&](FMaterialGraph& Graph) {
			return Skin(Graph, Textures, Profile);
		}),
			MaterialAssetWriter::WriteGraphMaterial(Context, TEXT("M_CrowdEyes"), {.Usages = Usages}, &Eyes),
			MaterialAssetWriter::WriteGraphMaterial(Context, TEXT("M_CrowdHair"), {.Blend = BLEND_Masked, .ShadingModel = MSM_Hair, .bIsTwoSided = true, .Usages = Usages},
				[&](FMaterialGraph& Graph) {
			return Hair(Graph, Textures);
		}),
			MaterialAssetWriter::WriteGraphMaterial(Context, TEXT("M_CrowdClothes"), {.ShadingModel = MSM_Cloth, .Usages = Usages},
				[&](FMaterialGraph& Graph) {
			return Clothes(Graph, Textures);
		}),
			MaterialAssetWriter::WriteGraphMaterial(Context, TEXT("M_CrowdLenses"), {.Blend = BLEND_Masked, .Usages = Usages}, &Lenses),
			MaterialAssetWriter::WriteGraphMaterial(Context, TEXT("M_CrowdLocks"), {.ShadingModel = MSM_Hair, .bIsTwoSided = true, .Usages = Usages}, &Locks),
		};
		static_assert(PersonSurfaceCount == 6, "Every surface of a person has its material.");
		TArray<UMaterialInterface*> Materials;

		for (const TValueOrError<UMaterial*, FString>& Material : Written)
		{
			if (Material.HasError())
			{
				return MakeError(Material.GetError());
			}

			Materials.Add(Material.GetValue());
		}

		if (TValueOrError<void, FString> Compiled = MaterialAssetWriter::Compile(Materials); Compiled.HasError())
		{
			return MakeError(Compiled.StealError());
		}

		return MakeValue(MoveTemp(Materials));
	}
}
