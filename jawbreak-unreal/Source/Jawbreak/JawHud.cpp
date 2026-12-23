#include "JawHud.h"

#include "Core/JawShape.h"
#include "Fonts/CompositeFont.h"
#include "Fonts/FontMeasure.h"
#include "Framework/Application/SlateApplication.h"
#include "Misc/App.h"
#include "Misc/Paths.h"
#include "Rendering/DrawElements.h"
#include "Rendering/SlateRenderer.h"

namespace
{
	const FLinearColor Ink(1.f, .94f, .83f), Deep(.002f, .019f, .027f), Red(1.f, .043f, .027f), Sun(1.f, .64f, .13f);
	enum class EAlign { Left, Center, Right };

	FString Number(int32 Value) { return FText::AsNumber(Value).ToString(); }
}

/** Draws in a space that is at least 640 by 360 units, whatever the window size. */
struct SJawHud::FPen
{
	const SJawHud& Hud; const FGeometry& Geo; FSlateWindowElementList& Out; int32 Layer; float Scale, W, H;

	void Box(float X, float Y, float Wide, float High, const FLinearColor& Color, const FSlateBrush& Brush)
	{
		FSlateDrawElement::MakeBox(Out, ++Layer, Geo.ToPaintGeometry(FVector2f(Wide * Scale, High * Scale), FSlateLayoutTransform(FVector2f(X * Scale, Y * Scale))), &Brush, ESlateDrawEffect::None, Color);
	}
	void Text(float X, float Y, const FString& String, float Size, const FLinearColor& Color, bool bTitle = false, EAlign Align = EAlign::Left)
	{
		const FSlateFontInfo Font(bTitle ? Hud.TitleFont : Hud.TextFont, FMath::Max(6.f, Size * Scale * .75f));
		if (Align != EAlign::Left)
		{
			const float Wide = static_cast<float>(FSlateApplication::Get().GetRenderer()->GetFontMeasureService()->Measure(String, Font).X) / Scale;
			X -= Align == EAlign::Center ? Wide * .5f : Wide;
		}
		const float Drop = bTitle ? 4.f : 2.f;
		FSlateDrawElement::MakeText(Out, ++Layer, Geo.ToPaintGeometry(FVector2f(W * Scale, Size * 2.f * Scale), FSlateLayoutTransform(FVector2f(X * Scale, (Y + Drop) * Scale))), String, Font, ESlateDrawEffect::None, Deep.CopyWithNewOpacity(Color.A * .85f));
		FSlateDrawElement::MakeText(Out, ++Layer, Geo.ToPaintGeometry(FVector2f(W * Scale, Size * 2.f * Scale), FSlateLayoutTransform(FVector2f(X * Scale, Y * Scale))), String, Font, ESlateDrawEffect::None, Color);
	}
	FSlateRect Button(float X, float Y, float Wide, float High, const FString& Label, float Size, const FLinearColor& Color)
	{
		const FSlateRect Area(X / W, Y / H, (X + Wide) / W, (Y + High) / H);
		const bool bOver = FJawHudState::Hit(Area, Hud.State->Mouse);
		Box(X, Y, Wide, High, bOver ? FMath::Lerp(Color, FLinearColor::White, .15f) : Color, Hud.Soft);
		Text(X + Wide * .5f, Y + High * .5f - Size * .62f, Label, Size, FLinearColor::White, false, EAlign::Center);
		return Area;
	}
};

void SJawHud::Construct(const FArguments& InArgs)
{
	State = InArgs._State;
	const FString Folder = FPaths::ProjectContentDir() / TEXT("Fonts");
	TitleFont = MakeShared<FStandaloneCompositeFont>(NAME_None, Folder / TEXT("Title.ttf"), EFontHinting::Default, EFontLoadingPolicy::LazyLoad);
	TextFont = MakeShared<FStandaloneCompositeFont>(NAME_None, Folder / TEXT("Text.ttf"), EFontHinting::Default, EFontLoadingPolicy::LazyLoad);
	Round.OutlineSettings.RoundingType = ESlateBrushRoundingType::HalfHeightRadius;
	ForceVolatile(true);
}

int32 SJawHud::OnPaint(const FPaintArgs& Args, const FGeometry& AllottedGeometry, const FSlateRect& MyCullingRect, FSlateWindowElementList& OutDrawElements, int32 LayerId, const FWidgetStyle& InWidgetStyle, bool bParentEnabled) const
{
	if (!State.IsValid() || !State->Sim) return LayerId;
	const float Wide = static_cast<float>(AllottedGeometry.GetLocalSize().X), High = static_cast<float>(AllottedGeometry.GetLocalSize().Y);
	if (Wide < 8.f || High < 8.f) return LayerId;
	const float Scale = FMath::Min(High / 720.f, Wide / 640.f);
	FPen Pen{ *this, AllottedGeometry, OutDrawElements, LayerId, Scale, Wide / Scale, High / Scale };

	const jaw::Mode Mode = State->Sim->mode;
	if (Mode == jaw::Mode::Play || Mode == jaw::Mode::Dead) PaintRide(Pen); else PaintMenu(Pen);

	const float Age = static_cast<float>(FApp::GetCurrentTime() - State->ToastTime);
	if (Age < 1.5f)
	{
		FLinearColor Color = State->bToastBad ? FLinearColor(1.f, .21f, .17f) : FLinearColor::White; Color.A = FMath::Clamp(Age * 10.f, 0.f, 1.f) * FMath::Clamp((1.5f - Age) * 3.f, 0.f, 1.f);
		Pen.Text(Pen.W * .5f, Pen.H * .19f - FMath::Max(0.f, Age - 1.1f) * 40.f, State->Toast, 46.f, Color, true, EAlign::Center);
	}
	if (State->bMaterialsMissing) Pen.Text(Pen.W * .5f, Pen.H - 90.f, TEXT("Materials are missing. Look for Jawbreak in the Output Log."), 22.f, Sun, false, EAlign::Center);
	return Pen.Layer;
}

void SJawHud::PaintRide(FPen& Pen) const
{
	const jaw::Sim& S = *State->Sim;
	Pen.Text(20.f, 10.f, Number(FMath::FloorToInt32(S.score)), 58.f, Ink);
	Pen.Text(22.f, 72.f, FString::Printf(TEXT("x%d"), S.mult()), 30.f, Sun);
	for (int32 i = 0; i < 44; ++i) // lives: your board, with a bite out of it for each one lost
	{
		float Beach, Wave; jaw::models::rail(i * 2 + 1, FMath::Clamp(S.lives, 1, 3), Beach, Wave);
		if (Beach > Wave) Pen.Box(Pen.W - 152.f + static_cast<float>(i) * 3.f, 35.f - Beach * 56.f, 3.2f, (Beach - Wave) * 56.f, Sun, Square);
	}
	Pen.Text(Pen.W - 20.f, 58.f, FString::Printf(TEXT("Set %d, %d ft"), S.set, S.feet()), 20.f, Ink, false, EAlign::Right);

	const float Wide = FMath::Min(300.f, Pen.W * .34f), X = Pen.W * .5f - Wide * .5f, Y = Pen.H - 34.f;
	Pen.Text(X - 10.f, Y - 7.f, TEXT("Foam ball"), 18.f, Ink, false, EAlign::Right); Pen.Text(X + Wide + 10.f, Y - 7.f, TEXT("Open face"), 18.f, Ink);
	Pen.Box(X, Y, Wide, 12.f, Deep.CopyWithNewOpacity(.8f), Square); Pen.Box(X, Y, Wide * .09f, 12.f, FLinearColor::White, Square); Pen.Box(X + Wide * .09f, Y, Wide * .36f, 12.f, Sun, Square);
	Pen.Box(X + Wide * FMath::Clamp((S.lead - 2.f) / 35.f, 0.f, 1.f) - 4.f, Y - 6.f, 8.f, 24.f, Red, Square);
	if (S.mode != jaw::Mode::Play) return;
	for (const FJawHudState::FMark& Mark : State->Marks)
	{
		const float Size = (Mark.bMeg ? 74.f : 44.f) * (1.f + .12f * FMath::Sin(S.time * 16.f)), MX = FMath::Clamp(Mark.At.X * Pen.W, 30.f, Pen.W - 30.f), MY = FMath::Clamp(Mark.At.Y * Pen.H, 90.f, Pen.H - 60.f);
		Pen.Box(MX - Size * .5f, MY - Size * .5f, Size, Size, Red, Round);
		Pen.Text(MX, MY - Size * .45f, TEXT("!"), Size * .7f, FLinearColor::White, false, EAlign::Center);
	}
}

void SJawHud::PaintMenu(FPen& Pen) const
{
	const jaw::Sim& S = *State->Sim; const bool bPaused = S.mode == jaw::Mode::Pause, bOver = State->bPlayed && !bPaused;
	Pen.Box(0.f, 0.f, Pen.W, Pen.H, Deep.CopyWithNewOpacity(.30f), Square); Pen.Box(0.f, 0.f, FMath::Min(Pen.W, 560.f), Pen.H, Deep.CopyWithNewOpacity(.55f), Square);
	FString Head = TEXT("Jawbreak"), Line = TEXT("A forty foot wave is closing behind you,"), Line2 = TEXT("and everything living in it is hungry.");
	if (bPaused) { Head = TEXT("Paused"); Line = TEXT("The sharks will wait."); Line2.Empty(); }
	else if (bOver)
	{
		Line2.Empty();
		switch (S.cause)
		{
		case jaw::Kind::Leaper: Head = TEXT("Swallowed"); Line = TEXT("It came straight out of the wall."); break;
		case jaw::Kind::Chaser: Head = TEXT("Chewed up"); Line = TEXT("It had been behind you the whole time."); break;
		case jaw::Kind::Meg: Head = TEXT("One bite"); Line = TEXT("The megalodon barely noticed you."); break;
		case jaw::Kind::Foam: Head = TEXT("Washed out"); Line = TEXT("The foam ball swallowed you,"); Line2 = TEXT("and the sharks did the rest."); break;
		default: Head = TEXT("Eaten"); Line = TEXT("A great white met you head on."); break;
		}
	}
	const float X = 50.f; float Y = FMath::Max(16.f, Pen.H * .5f - 270.f);
	Pen.Text(X, Y, Head, bPaused || bOver ? 72.f : 96.f, Ink, true); Y += 126.f;
	Pen.Text(X, Y, Line, 24.f, Ink); Pen.Text(X, Y + 28.f, Line2, 24.f, Ink); Y += 72.f;
	if (bOver)
	{
		struct FStat { FString Key, Value; };
		const FStat Stats[5] = {
			{ FString(State->bNewBest ? TEXT("New best") : TEXT("Score")), Number(FMath::FloorToInt32(S.score)) }, { TEXT("Best"), Number(State->Best) }, { TEXT("Set reached"), Number(S.set) },
			{ TEXT("Sharks stomped"), Number(S.stomps) }, { TEXT("Barrel time"), FString::Printf(TEXT("%.1fs"), S.barrel) } };
		for (int32 i = 0; i < 5; ++i)
		{
			const float SX = X + static_cast<float>(i % 3) * 150.f, SY = Y + static_cast<float>(i / 3) * 66.f;
			Pen.Box(SX, SY, 134.f, 3.f, Ink, Square); Pen.Text(SX, SY + 6.f, Stats[i].Key, 17.f, Ink); Pen.Text(SX, SY + 24.f, Stats[i].Value, 32.f, Ink);
		}
		Y += 140.f;
	}
	State->StartButton = Pen.Button(X, Y, 220.f, 62.f, bPaused ? TEXT("Keep surfing") : bOver ? TEXT("Paddle back out") : TEXT("Paddle in"), 28.f, Red); Y += 80.f;
	const TCHAR* const Help[4] = { TEXT("Left and right: climb and drop"), TEXT("Up: pump for speed. Down: stall into the barrel"), TEXT("Space: jump. P: pause. A gamepad works too"), TEXT("Land on a shark to stomp it. Three bites and you are lunch.") };
	for (const TCHAR* Row : Help) { Pen.Text(X, Y, Row, 20.f, Ink); Y += 27.f; }
	State->SoundButton = Pen.Button(Pen.W - 160.f, Pen.H - 58.f, 140.f, 42.f, State->bMuted ? TEXT("Sound off") : TEXT("Sound on"), 18.f, Deep.CopyWithNewOpacity(.8f));
}
