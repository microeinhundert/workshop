#include "Screens/LetterOutlines.h"

#include "Engine/FontFace.h"
#include "Logging/StructuredLog.h"

#include "Screens/WrittenText.h"
#include "Stage/StageLog.h"
#include "StageAssets.h"

THIRD_PARTY_INCLUDES_START
#include "ft2build.h"
#include FT_FREETYPE_H
#include FT_MULTIPLE_MASTERS_H
#include FT_OUTLINE_H
#include "hb-ot.h"
#include "hb.h"
THIRD_PARTY_INCLUDES_END

#if !IS_MONOLITHIC
// The engine's build of HarfBuzz asks its user for the memory it works in. In a
// program of one piece Slate's own (`FontCacheHarfBuzz.cpp`) serve every module.
extern "C"
{
	/**
	 * Takes memory for HarfBuzz.
	 */
	void* HarfBuzzMalloc(const size_t Bytes)
	{
		return FMemory::Malloc(Bytes);
	}

	/**
	 * Takes memory for so many items, each of them 0.
	 */
	void* HarfBuzzCalloc(const size_t Items, const size_t Bytes)
	{
		return Items * Bytes > 0 ? FMemory::MallocZeroed(Items * Bytes) : nullptr;
	}

	/**
	 * Takes memory in place of what is held, whose content it keeps.
	 */
	void* HarfBuzzRealloc(void* const Held, const size_t Bytes)
	{
		return FMemory::Realloc(Held, Bytes);
	}

	/**
	 * Gives memory of HarfBuzz back.
	 */
	void HarfBuzzFree(void* const Held)
	{
		FMemory::Free(Held);
	}
}
#endif

namespace Perihelion
{
	namespace
	{
		static_assert(sizeof(TCHAR) == sizeof(uint16), "HarfBuzz reads a text as UTF-16.");

		/**
		 * A text as HarfBuzz reads it.
		 */
		const uint16* Utf16Of(const FStringView Text)
		{
			return reinterpret_cast<const uint16*>(Text.GetData());
		}

		/**
		 * The characters of a text, a pair of halves as the one it stands for.
		 */
		TArray<hb_codepoint_t, TInlineAllocator<8>> CharactersOf(const FStringView Text)
		{
			TArray<hb_codepoint_t, TInlineAllocator<8>> Characters;

			for (int32 Index = 0; Index < Text.Len(); ++Index)
			{
				const hb_codepoint_t First = Text[Index];
				const bool bIsPair = First >= 0xD800 && First < 0xDC00 && Index + 1 < Text.Len() && Text[Index + 1] >= 0xDC00 && Text[Index + 1] < 0xE000;

				if (bIsPair)
				{
					++Index;
				}

				Characters.Add(bIsPair ? 0x10000 + ((First - 0xD800) << 10) + (static_cast<hb_codepoint_t>(Text[Index]) - 0xDC00) : First);
			}

			return Characters;
		}

		/**
		 * The outline that is being drawn.
		 */
		struct FPen
		{
			/**
			 * The letter's paths.
			 */
			TArray<FSvgContour>& Contours;

			/**
			 * Where the glyph stands on the line, units of the typeface.
			 */
			FVector2D Place = FVector2D(0.0, 0.0);

			/**
			 * An em of the typeface, its units.
			 */
			double Em = 1.0;

			/**
			 * A point of the glyph on the line, ems.
			 */
			FVector2D At(const FT_Vector& Point) const
			{
				return (FVector2D(static_cast<double>(Point.x), static_cast<double>(Point.y)) + Place) / Em;
			}

			/**
			 * Where the path has come to, ems.
			 */
			FVector2D Last() const
			{
				const FSvgContour& Contour = Contours.Last();

				return Contour.Curves.IsEmpty() ? Contour.Start : Contour.Curves.Last().End;
			}

			/**
			 * Draws on to a point.
			 */
			void Add(const FSvgCurve& Curve) const
			{
				Contours.Last().Curves.Add(Curve);
			}
		};

		/**
		 * Begins a path of a glyph at a point, as FreeType calls it with an `FPen`.
		 */
		int BeginPath(const FT_Vector* const To, void* const Data)
		{
			const FPen& Pen = *static_cast<FPen*>(Data);
			Pen.Contours.Add({.Start = Pen.At(*To), .bIsClosed = true});

			return 0;
		}

		/**
		 * Draws a straight line on to a point.
		 */
		int DrawLine(const FT_Vector* const To, void* const Data)
		{
			const FPen& Pen = *static_cast<FPen*>(Data);
			const FVector2D End = Pen.At(*To);
			Pen.Add({.First = Pen.Last(), .Second = End, .End = End, .bIsStraight = true});

			return 0;
		}

		/**
		 * Draws a curve with one control point on to a point, as the curve with two that is the same.
		 */
		int DrawQuadratic(const FT_Vector* const Control, const FT_Vector* const To, void* const Data)
		{
			const FPen& Pen = *static_cast<FPen*>(Data);
			const FVector2D Middle = Pen.At(*Control);
			const FVector2D End = Pen.At(*To);
			Pen.Add({.First = FMath::Lerp(Pen.Last(), Middle, 2.0 / 3.0), .Second = FMath::Lerp(End, Middle, 2.0 / 3.0), .End = End});

			return 0;
		}

		/**
		 * Draws a curve with two control points on to a point.
		 */
		int DrawCubic(const FT_Vector* const First, const FT_Vector* const Second, const FT_Vector* const To, void* const Data)
		{
			const FPen& Pen = *static_cast<FPen*>(Data);
			Pen.Add({.First = Pen.At(*First), .Second = Pen.At(*Second), .End = Pen.At(*To)});

			return 0;
		}

		/**
		 * What FreeType calls to draw a glyph with an `FPen`.
		 */
		constexpr FT_Outline_Funcs PenCalls{.move_to = BeginPath, .line_to = DrawLine, .conic_to = DrawQuadratic, .cubic_to = DrawCubic, .shift = 0, .delta = 0};

		/**
		 * The steps a curve is measured in.
		 */
		constexpr int32 MeasuredSteps = 16;

		/**
		 * How near to a letter's clearance its place is brought, ems.
		 */
		constexpr double ClearWithin = 0.0005;

		/**
		 * The distance between two letters' outlines, the later one
		 * moved along the line; no more than a distance asked for.
		 */
		double DistanceOf(const TConstArrayView<TPair<FVector2D, FVector2D>> One, const TConstArrayView<TPair<FVector2D, FVector2D>> Other, const double Moved, const double Most)
		{
			const FVector By(Moved, 0.0, 0.0);
			double Least = Most;

			for (const TPair<FVector2D, FVector2D>& Left : One)
			{
				const double End = FMath::Max(Left.Key.X, Left.Value.X);

				for (const TPair<FVector2D, FVector2D>& Right : Other)
				{
					if (FMath::Min(Right.Key.X, Right.Value.X) + Moved - End >= Least)
					{
						continue;
					}

					FVector OnLeft;
					FVector OnRight;
					FMath::SegmentDistToSegmentSafe(FVector(Left.Key, 0.0), FVector(Left.Value, 0.0), FVector(Right.Key, 0.0) + By, FVector(Right.Value, 0.0) + By, OnLeft, OnRight);
					Least = FMath::Min(Least, FVector::Distance(OnLeft, OnRight));
				}
			}

			return Least;
		}

		/**
		 * How far the last of some letters has to move along the line to stand clear of the one before it, ems.
		 */
		double ShortOf(const TConstArrayView<FLetterOutline> Letters, const double Clear)
		{
			if (Clear <= 0.0 || Letters.Num() < 2)
			{
				return 0.0;
			}

			const TArray<TPair<FVector2D, FVector2D>> Before = Letters[Letters.Num() - 2].Stretches();
			const TArray<TPair<FVector2D, FVector2D>> Last = Letters.Last().Stretches();
			double Moved = 0.0;
			double Distance = DistanceOf(Before, Last, Moved, Clear);

			// A letter moved by what it is short of comes no nearer than it should, whatever way its edge leans.
			while (Distance < Clear - ClearWithin)
			{
				Moved += Clear - Distance;
				Distance = DistanceOf(Before, Last, Moved, Clear);
			}

			return Moved;
		}
	}

	void FLetterOutline::Move(const FVector2D& By)
	{
		for (FSvgContour& Contour : Contours)
		{
			Contour.Start += By;

			for (FSvgCurve& Curve : Contour.Curves)
			{
				Curve.First += By;
				Curve.Second += By;
				Curve.End += By;
			}
		}
	}

	TArray<TPair<FVector2D, FVector2D>> FLetterOutline::Stretches() const
	{
		TArray<TPair<FVector2D, FVector2D>> Found;

		for (const FSvgContour& Contour : Contours)
		{
			FVector2D From = Contour.Start;
			FVector2D Point = From;

			for (const FSvgCurve& Curve : Contour.Curves)
			{
				const int32 Steps = Curve.bIsStraight ? 1 : MeasuredSteps;

				for (int32 Step = 1; Step <= Steps; ++Step)
				{
					const double Along = static_cast<double>(Step) / Steps;
					const double Left = 1.0 - Along;
					const FVector2D Next = Curve.bIsStraight ? Curve.End : Left * Left * Left * From + 3.0 * Left * Left * Along * Curve.First + 3.0 * Left * Along * Along * Curve.Second + Along * Along * Along * Curve.End;
					Found.Emplace(Point, Next);
					Point = Next;
				}

				From = Curve.End;
			}
		}

		return Found;
	}

	/**
	 * HarfBuzz's and FreeType's own handles of a typeface.
	 */
	struct FLetterOutlines::FFont
	{
		/**
		 * The handles of a typeface's bytes, which must outlive them.
		 */
		explicit FFont(const TArray<uint8>& Bytes, const TConstArrayView<Typefaces::FAxis> Axes)
		{
			hb_blob_t* const Blob = hb_blob_create(reinterpret_cast<const char*>(Bytes.GetData()), Bytes.Num(), HB_MEMORY_MODE_READONLY, nullptr, nullptr);
			hb_face_t* const Typeface = hb_face_create(Blob, 0);
			Handle = hb_font_create(Typeface);
			Em = FMath::Max(hb_face_get_upem(Typeface), 1U);
			hb_font_set_scale(Handle, static_cast<int>(Em), static_cast<int>(Em));
			hb_ot_font_set_funcs(Handle);
			TArray<hb_variation_t> Settings;

			for (const Typefaces::FAxis& Axis : Axes)
			{
				if (Axis.Tag[0] != '\0')
				{
					Settings.Add({.tag = HB_TAG(Axis.Tag[0], Axis.Tag[1], Axis.Tag[2], Axis.Tag[3]), .value = static_cast<float>(Axis.Value)});
				}
			}

			hb_font_set_variations(Handle, Settings.GetData(), Settings.Num());
			// The font holds the face, and the face the bytes.
			hb_face_destroy(Typeface);
			hb_blob_destroy(Blob);

			if (FT_Init_FreeType(&Library) == 0 && FT_New_Memory_Face(Library, Bytes.GetData(), Bytes.Num(), 0, &Glyphs) == 0)
			{
				SetOutlines(Settings);
			}
		}

		/**
		 * Freed once.
		 */
		FFont(const FFont&) = delete;

		/**
		 * Not assigned, for the same reason.
		 */
		FFont& operator=(const FFont&) = delete;

		/**
		 * Frees the handles.
		 */
		~FFont()
		{
			hb_font_destroy(Handle);
			// It frees its faces too.
			FT_Done_FreeType(Library);
		}

		/**
		 * Draws a glyph, in the typeface's own units; one it cannot read draws nothing. A path of a single point, with
		 * which a typeface marks where an accent goes, is left out: it has no ink, and stands outside the letter's.
		 */
		void Draw(const uint32 Glyph, FPen& Pen) const
		{
			if (Glyphs && FT_Load_Glyph(Glyphs, Glyph, FT_LOAD_NO_SCALE) == 0 && Glyphs->glyph->format == FT_GLYPH_FORMAT_OUTLINE)
			{
				FT_Outline_Decompose(&Glyphs->glyph->outline, &PenCalls, &Pen);
				// FreeType closes every path with a line to its start, so a point alone comes with one.
				Pen.Contours.RemoveAll([](const FSvgContour& Contour) {
					return Contour.Curves.Num() < 2;
				});
			}
		}

		/**
		 * Sets the axes of the outlines as those of the spacing, each other one at its own middle.
		 */
		void SetOutlines(const TConstArrayView<hb_variation_t> Settings) const
		{
			FT_MM_Var* Variable = nullptr;

			if (Settings.IsEmpty() || FT_Get_MM_Var(Glyphs, &Variable) != 0)
			{
				return;
			}

			TArray<FT_Fixed> Places;

			for (const FT_Var_Axis& Axis : MakeArrayView(Variable->axis, static_cast<int32>(Variable->num_axis)))
			{
				const hb_variation_t* const Setting = Settings.FindByPredicate([&Axis](const hb_variation_t& One) {
					return One.tag == Axis.tag;
				});
				// FreeType counts in the sixteenth bits of a whole.
				Places.Add(Setting ? FMath::RoundToInt64(65536.0 * Setting->value) : Axis.def);
			}

			FT_Set_Var_Design_Coordinates(Glyphs, Places.Num(), Places.GetData());
			FT_Done_MM_Var(Library, Variable);
		}

		/**
		 * The font as HarfBuzz sets it.
		 */
		hb_font_t* Handle = nullptr;

		/**
		 * FreeType's memory for this typeface.
		 */
		FT_Library Library = nullptr;

		/**
		 * The font as FreeType draws it, null where it cannot read it.
		 */
		FT_Face Glyphs = nullptr;

		/**
		 * An em, its units.
		 */
		uint32 Em = 1;
	};

	FLetterOutlines::FLetterOutlines(const Typefaces::FTypeface& Typeface) : Tracking(Typeface.Tracking), Clear(Typeface.Clear)
	{
		const FString Path = StageAssets::ObjectPath(StageAssets::TypefacePath(Typeface.Name));
		Face.Reset(LoadObject<UFontFace>(nullptr, *Path, nullptr, LOAD_NoWarn | LOAD_Quiet));

		if (!Face || !Face->GetFontFaceData()->HasData())
		{
			UE_LOGFMT(LogPerihelionStage, Error, "The typeface {Path} is missing: run npm run unreal:generate.", Path);

			return;
		}

		Font = MakeUnique<FFont>(Face->GetFontFaceData()->GetData(), Typeface.Axes);
	}

	FLetterOutlines::~FLetterOutlines() = default;

	bool FLetterOutlines::Has(const FStringView Letter) const
	{
		if (!Font)
		{
			return false;
		}

		for (const hb_codepoint_t Character : CharactersOf(Letter))
		{
			hb_codepoint_t Glyph = 0;

			if (!WrittenText::ShowsNothing(Character) && hb_font_get_nominal_glyph(Font->Handle, Character, &Glyph) == 0)
			{
				return false;
			}
		}

		return true;
	}

	double FLetterOutlines::Append(TArray<FLetterOutline>& Letters, const FStringView Text, const FLetterRun& Run, const double Place) const
	{
		if (!Font)
		{
			return Place;
		}

		hb_buffer_t* const Buffer = hb_buffer_create();
		hb_buffer_add_utf16(Buffer, Utf16Of(Text), Text.Len(), static_cast<unsigned int>(Run.Index), Run.Length);
		hb_buffer_set_direction(Buffer, Run.bIsRightToLeft ? HB_DIRECTION_RTL : HB_DIRECTION_LTR);
		hb_buffer_guess_segment_properties(Buffer);
		hb_shape(Font->Handle, Buffer, nullptr, 0);

		unsigned int Count = 0;
		const hb_glyph_info_t* const Glyphs = hb_buffer_get_glyph_infos(Buffer, &Count);
		const hb_glyph_position_t* const Positions = hb_buffer_get_glyph_positions(Buffer, &Count);
		const double Em = Font->Em;
		FVector2D At(Place * Em, 0.0);
		int32 Before = INDEX_NONE;

		/**
		 * Moves the letter just drawn, and the place behind it, clear of the one before it.
		 */
		const auto StandClear = [this, &Letters, &At, Em]() {
			const double Moved = ShortOf(Letters, Clear);
			Letters.Last().Move(FVector2D(Moved, 0.0));
			At.X += Moved * Em;
		};

		for (unsigned int Glyph = 0; Glyph < Count; ++Glyph)
		{
			// The glyphs of one letter follow each other.
			if (const int32 Index = static_cast<int32>(Glyphs[Glyph].cluster); Index != Before)
			{
				if (Before != INDEX_NONE)
				{
					StandClear();
					At.X += Tracking * Em;
				}

				Letters.Add({.Index = Index});
				Before = Index;
			}

			// The typeface has every letter it is given (`Has`), so what it has no glyph for shows nothing, and is not
			// to be drawn as the box that stands for a missing one.
			if (Glyphs[Glyph].codepoint == 0)
			{
				continue;
			}

			FPen Pen{.Contours = Letters.Last().Contours, .Place = At + FVector2D(Positions[Glyph].x_offset, Positions[Glyph].y_offset), .Em = Em};
			Font->Draw(Glyphs[Glyph].codepoint, Pen);
			At += FVector2D(Positions[Glyph].x_advance, Positions[Glyph].y_advance);
		}

		hb_buffer_destroy(Buffer);

		if (Before != INDEX_NONE)
		{
			StandClear();
		}

		return At.X / Em;
	}

	uint32 FLetterOutlines::ScriptOf(const FStringView Letter)
	{
		for (const hb_codepoint_t Character : CharactersOf(Letter))
		{
			const hb_script_t Script = hb_unicode_script(hb_unicode_funcs_get_default(), Character);

			if (Script != HB_SCRIPT_COMMON && Script != HB_SCRIPT_INHERITED && Script != HB_SCRIPT_UNKNOWN)
			{
				return static_cast<uint32>(Script);
			}
		}

		return 0;
	}
}
