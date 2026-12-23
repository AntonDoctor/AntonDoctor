#include "JawGame.h"

#include "JawHud.h"
#include "Core/JawShape.h"
#include "Core/JawSpray.h"

#include "Camera/CameraComponent.h"
#include "Components/AudioComponent.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/SkyAtmosphereComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/VolumetricCloudComponent.h"
#include "Engine/BlendableInterface.h"
#include "Engine/GameViewportClient.h"
#include "Engine/World.h"
#include "Framework/Application/SlateApplication.h"
#include "GameFramework/PlayerController.h"
#include "InputCoreTypes.h"
#include "Materials/Material.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/App.h"
#include "Misc/ConfigCacheIni.h"
#include "ProceduralMeshComponent.h"
#include "Sound/SoundWaveProcedural.h"

using jaw::V3;

namespace
{
	constexpr float BodyScale = 1.5f;
	constexpr int32 GullCount = 9;
	const V3 SunDir = jaw::unit(V3(.86f, .2f, .42f));

	// the game counts metres as forward, up, side; Unreal counts centimetres as forward, side, up
	FVector Dir(const V3& P) { return FVector(P.x, P.z, P.y); }
	FVector Spot(const V3& P) { return Dir(P) * 100.0; }
	FLinearColor Pack(const V3& P) { return FLinearColor(P.x, P.y, P.z, 1.f); }

	FTransform Place(const jaw::Pose& Q)
	{
		FTransform Result(FMatrix(Dir(Q.b.f), Dir(Q.b.s), Dir(Q.b.u), Spot(Q.p)));
		Result.SetScale3D(FVector(Q.scale.x, Q.scale.z, Q.scale.y)); return Result;
	}

	/** A pose given relative to another one that is scaled evenly. */
	jaw::Pose Within(const jaw::Pose& Parent, const jaw::Pose& Child)
	{
		const float K = Parent.scale.x; jaw::Pose Out; Out.p = Parent.p + Parent.b.turn(Child.p * K); Out.b = Parent.b * Child.b; Out.scale = Child.scale * K; return Out;
	}

	FColor Paint(const V3& C) // stored as square roots, which keeps detail in the dark colours
	{
		const auto Byte = [](float V) { return static_cast<uint8>(FMath::Clamp(FMath::RoundToInt(FMath::Sqrt(FMath::Max(V, 0.f)) * 255.f), 0, 255)); };
		return FColor(Byte(C.x), Byte(C.y), Byte(C.z), 255);
	}

	void Fill(UProceduralMeshComponent& Mesh, const jaw::Shape& Shape)
	{
		const int32 Num = static_cast<int32>(Shape.P.size()); TArray<FVector> P, N; TArray<FVector2D> UV, Local; TArray<FColor> C; TArray<FProcMeshTangent> T; TArray<int32> I;
		P.Reserve(Num); N.Reserve(Num); UV.Reserve(Num); Local.Reserve(Num); C.Reserve(Num);
		for (int32 i = 0; i < Num; ++i)
		{
			P.Add(Spot(Shape.P[i])); N.Add(Dir(Shape.N[i])); UV.Add(FVector2D(Shape.T[i * 2], Shape.T[i * 2 + 1])); Local.Add(FVector2D(Shape.P[i].x, Shape.P[i].y)); C.Add(Paint(Shape.C[i]));
		}
		I.Append(Shape.I.data(), static_cast<int32>(Shape.I.size()));
		const TArray<FVector2D> None; Mesh.CreateMeshSection(0, P, I, N, UV, Local, None, None, C, T, false);
	}
}

/** Everything that is not an Unreal object. */
struct FJawCore
{
	struct FGrid { TArray<FVector> P, N; TArray<FVector2D> A, B, C, D; TArray<FColor> Color; TArray<FProcMeshTangent> T; bool bMade = false;
		void Size(int32 Num) { P.SetNum(Num); N.SetNum(Num); A.SetNum(Num); B.SetNum(Num); C.SetNum(Num); D.SetNum(Num); Color.SetNum(Num); T.SetNum(Num); } };

	jaw::Sim Sim; jaw::Wave Wave; jaw::Synth Synth; jaw::Spray Spray{ Wave, Synth }; jaw::Surfer Surfer;
	FGrid WaveGrid, SprayGrid, SheetGrid;
	V3 Rider, CamAt{ -9.f, 5.f, 8.f }, CamTo{ 8.f, 3.f, 0.f }, CamUp{ 0.f, 1.f, 0.f }; float Fov = 68.f;
	TArray<int16> Samples; TArray<int32> SharkIds; float GullSeed[GullCount];
	TSharedPtr<FJawHudState> Hud = MakeShared<FJawHudState>(); TSharedPtr<SJawHud> Widget; bool bReady = false;

	/** Creates the section the first time and only moves its points after that. */
	static void Push(UProceduralMeshComponent& Mesh, FGrid& G, const std::vector<int>& Index)
	{
		if (G.bMade) { Mesh.UpdateMeshSection(0, G.P, G.N, G.A, G.B, G.C, G.D, G.Color, G.T); return; }
		TArray<int32> I; I.Append(Index.data(), static_cast<int32>(Index.size()));
		Mesh.CreateMeshSection(0, G.P, I, G.N, G.A, G.B, G.C, G.D, G.Color, G.T, false); G.bMade = true;
	}
};

// ---------- game mode ----------
AJawGameMode::AJawGameMode() { DefaultPawnClass = nullptr; }
void AJawGameMode::StartPlay() { Super::StartPlay(); GetWorld()->SpawnActor<AJawWorld>(); }

// ---------- scene ----------
AJawWorld::AJawWorld()
{
	PrimaryActorTick.bCanEverTick = true;
	Base = CreateDefaultSubobject<USceneComponent>(TEXT("Base")); SetRootComponent(Base);
	Camera = CreateDefaultSubobject<UCameraComponent>(TEXT("Camera")); Camera->SetupAttachment(Base);
	Sun = CreateDefaultSubobject<UDirectionalLightComponent>(TEXT("Sun")); Sun->SetupAttachment(Base);
	Atmosphere = CreateDefaultSubobject<USkyAtmosphereComponent>(TEXT("Atmosphere")); Atmosphere->SetupAttachment(Base);
	SkyLight = CreateDefaultSubobject<USkyLightComponent>(TEXT("SkyLight")); SkyLight->SetupAttachment(Base);
	Haze = CreateDefaultSubobject<UExponentialHeightFogComponent>(TEXT("Haze")); Haze->SetupAttachment(Base);
	Clouds = CreateDefaultSubobject<UVolumetricCloudComponent>(TEXT("Clouds")); Clouds->SetupAttachment(Base);
	Speaker = CreateDefaultSubobject<UAudioComponent>(TEXT("Speaker")); Speaker->SetupAttachment(Base); Speaker->bAutoActivate = false; Speaker->bAllowSpatialization = false;

	Sun->SetMobility(EComponentMobility::Movable); SkyLight->SetMobility(EComponentMobility::Movable); Haze->SetMobility(EComponentMobility::Movable);
	Sun->SetAtmosphereSunLight(true); Sun->SetIntensity(10.f); Sun->bEnableLightShaftBloom = true; Sun->BloomScale = .12f; Sun->BloomThreshold = .2f;
	Sun->SetRelativeRotation(FRotationMatrix::MakeFromX(-Dir(SunDir)).Rotator());
	SkyLight->bRealTimeCapture = true; SkyLight->SetIntensity(1.f);
	Haze->SetFogDensity(.006f); Haze->SetFogHeightFalloff(.08f);

	FPostProcessSettings& Film = Camera->PostProcessSettings;
	Film.bOverride_AutoExposureBias = true; Film.AutoExposureBias = .4f;
	Film.bOverride_AutoExposureSpeedUp = true; Film.AutoExposureSpeedUp = 1.5f; Film.bOverride_AutoExposureSpeedDown = true; Film.AutoExposureSpeedDown = .8f;
	Film.bOverride_BloomIntensity = true; Film.BloomIntensity = .8f;
	Film.bOverride_MotionBlurAmount = true; Film.MotionBlurAmount = .35f;
	Film.bOverride_VignetteIntensity = true; Film.VignetteIntensity = .5f;
	Film.bOverride_SceneFringeIntensity = true; Film.SceneFringeIntensity = .35f;
	Film.bOverride_FilmGrainIntensity = true; Film.FilmGrainIntensity = .12f;
	Film.bOverride_ColorSaturation = true; Film.ColorSaturation = FVector4(1.08, 1.08, 1.08, 1.0);
	Film.bOverride_ColorContrast = true; Film.ColorContrast = FVector4(1.06, 1.06, 1.06, 1.0);
}

UProceduralMeshComponent* AJawWorld::AddMesh(UMaterialInterface* Material, bool bShadow)
{
	UProceduralMeshComponent* Mesh = NewObject<UProceduralMeshComponent>(this);
	Mesh->SetupAttachment(Base); Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision); Mesh->SetCastShadow(bShadow); Mesh->RegisterComponent();
	if (Material) Mesh->SetMaterial(0, Material);
	return Mesh;
}

UMaterialInstanceDynamic* AJawWorld::LoadMaterial(const TCHAR* Name)
{
	UMaterialInterface* Found = LoadObject<UMaterialInterface>(nullptr, *FString::Printf(TEXT("/Game/Jawbreak/%s.%s"), Name, Name));
	if (!Found) { UE_LOG(LogTemp, Error, TEXT("Jawbreak: material %s is missing. Content/Python/jaw_setup.py creates it when the editor starts."), Name); Core->Hud->bMaterialsMissing = true; return nullptr; }
	return UMaterialInstanceDynamic::Create(Found, this);
}

void AJawWorld::BeginPlay()
{
	Super::BeginPlay();
	Core = MakeShared<FJawCore>(); FJawCore& C = *Core; C.Hud->Sim = &C.Sim;
	if (UMaterialInterface* CloudMat = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/EngineSky/VolumetricClouds/m_SimpleVolumetricCloud_Inst.m_SimpleVolumetricCloud_Inst"))) Clouds->SetMaterial(CloudMat);

	WaterMat = LoadMaterial(TEXT("M_Water")); SprayMat = LoadMaterial(TEXT("M_Spray")); SheetMat = LoadMaterial(TEXT("M_Sheet")); LensMat = LoadMaterial(TEXT("M_Lens"));
	const auto Skin = [this](float Roughness, float Detail) { UMaterialInstanceDynamic* M = LoadMaterial(TEXT("M_Skin")); if (M) { M->SetScalarParameterValue(TEXT("Roughness"), Roughness); M->SetScalarParameterValue(TEXT("DetailAmount"), Detail); } return M; };
	for (UMaterialInstanceDynamic* M : { SprayMat.Get(), SheetMat.Get() }) if (M) M->SetVectorParameterValue(TEXT("Sun"), FLinearColor(Dir(SunDir)));
	if (LensMat) Camera->AddOrUpdateBlendable(LensMat.Get(), 1.f);

	// water
	WaveMesh = AddMesh(WaterMat, true); C.WaveGrid.Size(jaw::Wave::NX * jaw::Wave::NU);
	UProceduralMeshComponent* Ocean = AddMesh(WaterMat, false);
	{
		TArray<FVector> P, N; TArray<FVector2D> A, B, Flat, High; const TArray<int32> I = { 0, 1, 2, 0, 2, 3 }; const TArray<FColor> NoColor; TArray<FProcMeshTangent> T; const float Far = 16384.f; // a power of two, so half precision keeps it exact
		const V3 Corners[4] = { V3(-Far, -1.5f, -Far), V3(-Far, -1.5f, Far), V3(Far, -1.5f, Far), V3(Far, -1.5f, -Far) };
		for (const V3& Q : Corners) { P.Add(Spot(Q)); N.Add(FVector::UpVector); A.Add(FVector2D(-9.0, 0.0)); B.Add(FVector2D(0.0, -9.0)); Flat.Add(FVector2D(Q.x, Q.z)); High.Add(FVector2D(Q.y, 0.0)); T.Add(FProcMeshTangent(1.f, 0.f, 0.f)); }
		Ocean->CreateMeshSection(0, P, I, N, A, B, Flat, High, NoColor, T, false);
	}
	SprayMesh = AddMesh(SprayMat, false); C.SprayGrid.Size(jaw::Spray::Max * 4); SheetMesh = AddMesh(SheetMat, false); C.SheetGrid.Size(jaw::Spray::SN * jaw::Spray::SR);

	// surfer
	UMaterialInstanceDynamic* Body = Skin(.42f, 0.f); UMaterialInstanceDynamic* Gloss = Skin(.12f, 0.f);
	for (const jaw::Surfer::Part& Part : C.Surfer.parts) { UProceduralMeshComponent* M = AddMesh(Body, true); Fill(*M, C.Surfer.meshes[Part.mesh]); SurferParts.Add(M); }
	for (int32 Lives = 1; Lives < 4; ++Lives) { UProceduralMeshComponent* M = AddMesh(Gloss, true); Fill(*M, jaw::models::board(Lives)); Boards.Add(M); }

	// sharks
	const jaw::Shape Shapes[4] = { jaw::models::sharkBody(), jaw::models::sharkThroat(), jaw::models::sharkJaw(true), jaw::models::sharkJaw(false) };
	UMaterialInstanceDynamic* Hide = Skin(.34f, 1.f);
	for (int32 i = 0; i < jaw::Sim::MaxSharks; ++i)
	{
		UMaterialInstanceDynamic* Swim = Skin(.34f, 1.f); if (Swim) Swim->SetScalarParameterValue(TEXT("SwimAmount"), 1.f);
		SharkMats.Add(Swim);
		for (int32 k = 0; k < 4; ++k) { UProceduralMeshComponent* M = AddMesh(k == 0 ? Swim : Hide, k != 1); Fill(*M, Shapes[k]); M->SetVisibility(false); SharkParts.Add(M); }
	}

	// scenery
	Fill(*AddMesh(Skin(.95f, 0.f), false), jaw::models::island());
	const jaw::Shape Gull[3] = { jaw::models::gullWing(1.f), jaw::models::gullWing(-1.f), jaw::models::gullBody() };
	for (int32 i = 0; i < GullCount; ++i) { C.GullSeed[i] = FMath::FRandRange(0.f, 100.f); for (const jaw::Shape& G : Gull) { UProceduralMeshComponent* M = AddMesh(Body, false); Fill(*M, G); GullParts.Add(M); } }
	UMaterialInstanceDynamic* Bright = Skin(.5f, 0.f); if (Bright) Bright->SetScalarParameterValue(TEXT("Glow"), 12.f);
	SpareBoard = AddMesh(Gloss, true); Fill(*SpareBoard, jaw::models::board(3)); SpareRing = AddMesh(Bright, false); Fill(*SpareRing, jaw::models::ring());

	// sound: one endless stream that the synth keeps topped up
	Stream = NewObject<USoundWaveProcedural>(this); Stream->SetSampleRate(jaw::Synth::Rate); Stream->NumChannels = 1; Stream->Duration = 10000.f; Stream->SoundGroup = SOUNDGROUP_Default; Stream->bLooping = false;
	FeedSound(0.f); Speaker->SetSound(Stream); Speaker->Play();

	// events
	C.Sim.onToast = [this](const std::string& Text, bool bBad) { Core->Hud->Toast = UTF8_TO_TCHAR(Text.c_str()); Core->Hud->bToastBad = bBad; Core->Hud->ToastTime = FApp::GetCurrentTime(); };
	C.Sim.onEvent = [this](jaw::Ev E, V3 P, V3 N, float Size) { Core->Spray.on(E, P, N, Size, Core->Rider); };
	GConfig->GetInt(TEXT("Jawbreak"), TEXT("Best"), C.Hud->Best, GGameUserSettingsIni); GConfig->GetBool(TEXT("Jawbreak"), TEXT("Muted"), C.Hud->bMuted, GGameUserSettingsIni); C.Synth.muted = C.Hud->bMuted;
	if (UGameViewportClient* Viewport = GetWorld()->GetGameViewport())
	{
		SAssignNew(C.Widget, SJawHud).State(C.Hud).Visibility(EVisibility::HitTestInvisible); Viewport->AddViewportWidgetContent(C.Widget.ToSharedRef(), 10);
	}
	for (int32 i = 0; i < 40; ++i) C.Sim.step(.03f);
	if (C.Sim.spawn(jaw::Kind::Cruiser)) { C.Sim.sharks.back().x = 60.f; C.Sim.sharks.back().u = .3f; }
	C.bReady = true;
}

void AJawWorld::EndPlay(const EEndPlayReason::Type EndPlayReason)
{
	if (Core.IsValid() && Core->Widget.IsValid())
	{
		if (UGameViewportClient* Viewport = GetWorld()->GetGameViewport()) Viewport->RemoveViewportWidgetContent(Core->Widget.ToSharedRef());
		Core->Hud->Sim = nullptr; Core->Widget.Reset();
	}
	if (Speaker) Speaker->Stop();
	Super::EndPlay(EndPlayReason);
}

// ---------- running ----------
void AJawWorld::StartRide() { Core->Spray.reset(); Core->Hud->bPlayed = true; Core->Hud->bNewBest = false; Core->Sim.begin(); }
void AJawWorld::TogglePause() { jaw::Mode& M = Core->Sim.mode; if (M == jaw::Mode::Play) M = jaw::Mode::Pause; else if (M == jaw::Mode::Pause) M = jaw::Mode::Play; }

void AJawWorld::ReadInput(APlayerController& Player)
{
	jaw::Sim& S = Core->Sim; FJawHudState& Hud = *Core->Hud;
	const auto Down = [&Player](const FKey& A, const FKey& B, const FKey& Pad) { return Player.IsInputKeyDown(A) || Player.IsInputKeyDown(B) || Player.IsInputKeyDown(Pad) ? 1.f : 0.f; };
	const auto Stick = [&Player](const FKey& Axis) { const float V = Player.GetInputAnalogKeyState(Axis); return FMath::Abs(V) < .2f ? 0.f : V; };
	S.steer = FMath::Clamp(Down(EKeys::Right, EKeys::D, EKeys::Gamepad_DPad_Right) - Down(EKeys::Left, EKeys::A, EKeys::Gamepad_DPad_Left) + Stick(EKeys::Gamepad_LeftX), -1.f, 1.f);
	S.pump = FMath::Clamp(Down(EKeys::Up, EKeys::W, EKeys::Gamepad_DPad_Up) - Down(EKeys::Down, EKeys::S, EKeys::Gamepad_DPad_Down) + Stick(EKeys::Gamepad_LeftY), -1.f, 1.f);

	float MX = 0.f, MY = 0.f; int32 Wide = 0, High = 0; Player.GetViewportSize(Wide, High);
	Hud.Mouse = Wide > 0 && High > 0 && Player.GetMousePosition(MX, MY) ? FVector2f(MX / static_cast<float>(Wide), MY / static_cast<float>(High)) : FVector2f(-1.f, -1.f);
	const bool bMenu = S.mode == jaw::Mode::Menu || S.mode == jaw::Mode::Pause, bClick = bMenu && Player.WasInputKeyJustPressed(EKeys::LeftMouseButton);
	if (Player.WasInputKeyJustPressed(EKeys::M) || (bClick && FJawHudState::Hit(Hud.SoundButton, Hud.Mouse)))
	{
		Hud.bMuted = Core->Synth.muted = !Hud.bMuted; GConfig->SetBool(TEXT("Jawbreak"), TEXT("Muted"), Hud.bMuted, GGameUserSettingsIni);
	}
	const bool bJump = Player.WasInputKeyJustPressed(EKeys::SpaceBar) || Player.WasInputKeyJustPressed(EKeys::Gamepad_FaceButton_Bottom);
	if (Player.WasInputKeyJustPressed(EKeys::P) || Player.WasInputKeyJustPressed(EKeys::Gamepad_Special_Right)) TogglePause();
	else if (S.mode == jaw::Mode::Play) { if (bJump) S.wantJump = .15f; }
	else if (bMenu && (bJump || Player.WasInputKeyJustPressed(EKeys::Enter) || (bClick && FJawHudState::Hit(Hud.StartButton, Hud.Mouse)))) { if (S.mode == jaw::Mode::Pause) TogglePause(); else StartRide(); }
}

void AJawWorld::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	if (!Core.IsValid() || !Core->bReady) return;
	FJawCore& C = *Core; jaw::Sim& S = C.Sim; const float Real = FMath::Min(DeltaSeconds, .1f);
	APlayerController* Player = GetWorld()->GetFirstPlayerController();
	if (Player)
	{
		if (Player->GetViewTarget() != this) { Player->bAutoManageActiveCameraTarget = false; Player->SetViewTarget(this); Player->bShowMouseCursor = true; FInputModeGameAndUI Input; Input.SetHideCursorDuringCapture(false); Player->SetInputMode(Input); }
		ReadInput(*Player);
	}
	if (S.mode == jaw::Mode::Play && FSlateApplication::IsInitialized() && !FSlateApplication::Get().IsActive()) TogglePause();
	FeedSound(Real);
	if (S.mode == jaw::Mode::Pause) return;

	float Step = Real;
	if (S.mode == jaw::Mode::Dead)
	{
		S.deadTime += Real; Step *= .3f;
		if (S.deadTime > 1.7f)
		{
			S.mode = jaw::Mode::Menu; const int32 Score = FMath::FloorToInt32(S.score); C.Hud->bNewBest = Score > C.Hud->Best;
			if (C.Hud->bNewBest) { C.Hud->Best = Score; GConfig->SetInt(TEXT("Jawbreak"), TEXT("Best"), Score, GGameUserSettingsIni); GConfig->Flush(false, GGameUserSettingsIni); }
		}
	}
	else if (C.Spray.slow > 0.f) { C.Spray.slow -= Real; if (S.mode == jaw::Mode::Play) Step *= .42f; }
	for (float Left = Step; Left > 0.f; Left -= .034f) S.step(FMath::Min(Left, .034f));
	Show(Step, Player);
}

void AJawWorld::FeedSound(float Seconds)
{
	if (!Stream) return;
	Core->Synth.tick(Core->Sim, Seconds); Core->Samples.SetNumUninitialized(1024);
	for (int32 Guard = 0; Guard < 16 && Stream->GetAvailableAudioByteCount() < jaw::Synth::Rate / 5; ++Guard) // about a tenth of a second ahead
	{
		Core->Synth.render(Core->Samples.GetData(), Core->Samples.Num()); Stream->QueueAudio(reinterpret_cast<const uint8*>(Core->Samples.GetData()), Core->Samples.Num() * static_cast<int32>(sizeof(int16)));
	}
}

void AJawWorld::Show(float Seconds, APlayerController* Player)
{
	FJawCore& C = *Core; jaw::Sim& S = C.Sim; jaw::Spray& Fx = C.Spray; const float Time = S.time, K = 1.f - FMath::Exp(-Seconds * 7.f); const bool bPlay = S.mode == jaw::Mode::Play;
	V3 P, N, Up; S.surf(0.f, S.u, P, N, Up);

	// surfer
	jaw::Pose Root; Root.scale = V3(BodyScale, BodyScale, BodyScale); Root.p = P + N * (S.h + .08f) + V3(0.f, S.h * .25f, 0.f);
	V3 Ahead = V3(1.f, 0.f, 0.f) + Up * (S.vu * .75f); if (S.air) Ahead += N * FMath::Clamp(S.vh * .035f, -.4f, .4f);
	Root.b = jaw::look(Ahead, N * .82f + V3(0.f, .18f, 0.f) - Up * (S.lean * .45f)) * jaw::yaw(-S.spin); C.Rider = Root.p;
	const bool bBlink = bPlay && S.safe > 0.f && S.lives < 3 && FMath::Sin(Time * 40.f) > .3f, bSeen = S.mode != jaw::Mode::Dead && !bBlink; const float Lean = FMath::Abs(S.lean);
	C.Surfer.pose(S.air ? .75f : .35f + Lean * .4f + (S.pump > 0.f && bPlay ? .25f : 0.f) + (S.lead < 16.f ? .25f : 0.f), S.lean, S.air ? 1.f : .35f + Lean * .4f, Time);
	for (int32 i = 0; i < SurferParts.Num(); ++i) { SurferParts[i]->SetVisibility(bSeen); SurferParts[i]->SetWorldTransform(Place(Within(Root, C.Surfer.parts[i].pose))); }
	for (int32 i = 0; i < Boards.Num(); ++i) { Boards[i]->SetVisibility(bSeen && i == FMath::Clamp(S.lives, 1, 3) - 1); Boards[i]->SetWorldTransform(Place(Root)); }

	// sharks
	C.Hud->Marks.Reset(); int32 Wide = 1, High = 1; if (Player) Player->GetViewportSize(Wide, High);
	for (int32 i = 0; i < jaw::Sim::MaxSharks; ++i)
	{
		const bool bHere = i < static_cast<int32>(S.sharks.size());
		for (int32 k = 0; k < 4; ++k) SharkParts[i * 4 + k]->SetVisibility(bHere);
		if (!bHere) continue;
		const jaw::Shark& Q = S.sharks[i]; jaw::Pose Body; Body.p = Q.body(); Body.scale = V3(Q.size, Q.size, Q.size);
		Body.b = jaw::look(V3(Q.dir(), 0.f, 0.f) + Q.n * FMath::Clamp(Q.climb * .13f, -1.1f, 1.1f), Q.n + Q.up * (FMath::Sin(Q.t * 3.f + Q.phase) * .12f));
		const float Snap = Q.open > .6f ? FMath::Sin(Q.t * 16.f) * .1f : 0.f; jaw::Pose Jaw; Jaw.p = V3(jaw::models::Hinge, 0.f, 0.f);
		SharkParts[i * 4]->SetWorldTransform(Place(Body)); SharkParts[i * 4 + 1]->SetWorldTransform(Place(Body));
		Jaw.b = jaw::pitch(Q.open * .45f + Snap); SharkParts[i * 4 + 2]->SetWorldTransform(Place(Within(Body, Jaw)));
		Jaw.b = jaw::pitch(-Q.open * .72f - Snap); SharkParts[i * 4 + 3]->SetWorldTransform(Place(Within(Body, Jaw)));
		if (SharkMats[i]) SharkMats[i]->SetScalarParameterValue(TEXT("Swim"), Q.t * 9.f + Q.phase);
		FVector2D At; const bool bMeg = Q.kind == jaw::Kind::Meg;
		if (Q.warn && !Q.stomped && Player && Wide > 0 && High > 0 && Player->ProjectWorldLocationToScreen(Spot(Q.p + Q.n * (bMeg ? 5.f : 2.4f)), At)) C.Hud->Marks.Add({ FVector2f(static_cast<float>(At.X) / static_cast<float>(Wide), static_cast<float>(At.Y) / static_cast<float>(High)), bMeg });
	}

	// pickup and birds
	SpareBoard->SetVisibility(S.spareOn); SpareRing->SetVisibility(S.spareOn);
	if (S.spareOn)
	{
		V3 A, B, T; S.surf(S.spareX, S.spareU, A, B, T); jaw::Pose Q; Q.p = A + B * 1.3f; Q.b = jaw::look(V3(1.f, 0.f, 0.f), B); SpareRing->SetWorldTransform(Place(Q));
		Q.scale = V3(1.25f, 1.25f, 1.25f); Q.b = Q.b * jaw::yaw(Time * 3.f); SpareBoard->SetWorldTransform(Place(Q));
	}
	for (int32 i = 0; i < GullCount; ++i)
	{
		const float G = C.GullSeed[i], I = static_cast<float>(i), R = 8.f + FMath::Fmod(G * 7.1f, 14.f), A = Time * (.15f + FMath::Fmod(G * 3.3f, .15f)) + G;
		const float Flap = FMath::Sin(Time * (6.f + FMath::Fmod(G, 3.f)) + I) * (FMath::Sin(Time * .7f + I * 2.f) > -.2f ? .55f : .1f) + .12f;
		jaw::Pose Bird; Bird.scale = V3(1.5f, 1.5f, 1.5f); Bird.p = V3(45.f + FMath::Fmod(G * 13.f, 75.f) + FMath::Cos(A) * R, 17.f + FMath::Fmod(G * 5.f, 17.f) + FMath::Sin(A * 2.f) * 3.f, 5.f + FMath::Fmod(G * 11.f, 55.f) + FMath::Sin(A) * R);
		Bird.b = jaw::look(V3(-FMath::Sin(A), 0.f, FMath::Cos(A)), V3(0.f, 1.f, 0.f)); jaw::Pose Wing;
		Wing.b = jaw::roll(Flap); GullParts[i * 3]->SetWorldTransform(Place(Within(Bird, Wing))); Wing.b = jaw::roll(-Flap); GullParts[i * 3 + 1]->SetWorldTransform(Place(Within(Bird, Wing))); GullParts[i * 3 + 2]->SetWorldTransform(Place(Bird));
	}

	// camera rides behind, tucked inside the barrel
	const float Tube = S.curlAt(-8.f), Tall = Wide < High ? 1.25f : 1.f; V3 B, BN, BT; S.surf(-8.2f, FMath::Clamp(S.u, -.1f, .9f), B, BN, BT);
	V3 Want = B + BN * (jaw::mix(3.6f, 2.9f, Tube) * Tall) + V3(-1.2f * Tall, .9f, jaw::mix(2.4f, .6f, Tube)); Want.y = FMath::Max(Want.y, 2.2f);
	C.CamAt = jaw::mix(C.CamAt, Want, K); C.CamTo = jaw::mix(C.CamTo, P + N * (1.3f + S.h * .4f) + V3(9.f, .5f, 0.f), K); C.CamUp = jaw::mix(C.CamUp, V3(0.f, 1.f, 0.f) + N * .35f, K);
	const float Shake = Fx.shake * .45f + jaw::smooth(12.f, 5.f, S.lead) * .07f; const V3 Eye = C.CamAt + V3(0.f, FMath::FRandRange(-Shake, Shake), FMath::FRandRange(-Shake, Shake));
	jaw::Pose View; View.p = Eye; View.b = jaw::look(C.CamTo - Eye, jaw::unit(C.CamUp) + V3(0.f, 0.f, S.lean * .17f + (S.air ? FMath::Sin(S.spin) * .06f : 0.f)));
	Camera->SetWorldTransform(Place(View));
	C.Fov += ((Tall > 1.f ? 84.f : 68.f) + (S.speed - 25.f) * .7f + Fx.rush * 5.f - (Fx.slow > 0.f ? 5.f : 0.f) - C.Fov) * K;
	const float Aspect = High > 0 ? static_cast<float>(Wide) / static_cast<float>(High) : 1.78f; // Unreal wants the horizontal angle
	Camera->SetFieldOfView(FMath::RadiansToDegrees(2.f * FMath::Atan(FMath::Tan(FMath::DegreesToRadians(C.Fov) * .5f) * Aspect)));

	Fx.tick(S, Seconds, C.Rider); C.Wave.tick(S, Seconds); Fx.face(Eye, View.b.s, View.b.u); ShowWater(); ShowSpray();
	if (LensMat)
	{
		LensMat->SetScalarParameterValue(TEXT("T"), FMath::Fmod(Time, 1000.f)); LensMat->SetScalarParameterValue(TEXT("Aspect"), Aspect); LensMat->SetScalarParameterValue(TEXT("Wet"), Fx.wet); LensMat->SetScalarParameterValue(TEXT("Rush"), Fx.rush * .065f + Fx.flash * .05f);
		LensMat->SetScalarParameterValue(TEXT("Flash"), Fx.flash); LensMat->SetScalarParameterValue(TEXT("Bitten"), S.mode == jaw::Mode::Dead ? .8f : Fx.bitten); LensMat->SetScalarParameterValue(TEXT("FoamEdge"), bPlay ? jaw::smooth(12.f, 5.f, S.lead) : 0.f);
	}
}

void AJawWorld::ShowWater()
{
	FJawCore& C = *Core; const jaw::Wave& W = C.Wave; const jaw::Sim& S = C.Sim; FJawCore::FGrid& G = C.WaveGrid;
	for (int32 i = 0; i < G.P.Num(); ++i)
	{
		const V3& P = W.P[i]; const jaw::Wave::Data& D = W.D[i];
		G.P[i] = Spot(P); G.N[i] = Dir(W.N[i]); G.A[i] = FVector2D(D.u, D.foam); G.B[i] = FVector2D(D.curl, D.wake); G.C[i] = FVector2D(P.x, P.z); G.D[i] = FVector2D(P.y, 0.0);
		G.T[i] = FProcMeshTangent((FVector::ForwardVector - G.N[i] * G.N[i].X).GetSafeNormal(), false);
	}
	FJawCore::Push(*WaveMesh, G, W.I);
	if (!WaterMat) return;
	WaterMat->SetScalarParameterValue(TEXT("T"), FMath::Fmod(S.time, 1050.f)); WaterMat->SetScalarParameterValue(TEXT("Dist"), FMath::Fmod(S.dist, jaw::Wave::Wrap)); WaterMat->SetScalarParameterValue(TEXT("Flow"), FMath::Fmod(S.time * 5.f, jaw::Wave::Wrap)); WaterMat->SetScalarParameterValue(TEXT("L"), S.L);
	WaterMat->SetScalarParameterValue(TEXT("Touch"), S.mode == jaw::Mode::Dead ? 0.f : S.air ? FMath::Max(0.f, 1.f - S.h * .5f) : 1.f); WaterMat->SetVectorParameterValue(TEXT("CamP"), Pack(C.CamAt));
	const auto Name = [](const TCHAR* Prefix, int32 i) { return FName(*FString::Printf(TEXT("%s%d"), Prefix, i)); };
	for (int32 i = 0; i < jaw::Wave::Rings; ++i) { const jaw::Wave::Ring& R = W.rings[i]; WaterMat->SetVectorParameterValue(Name(TEXT("RP"), i), Pack(R.p)); WaterMat->SetScalarParameterValue(Name(TEXT("RT"), i), R.age); WaterMat->SetScalarParameterValue(Name(TEXT("RS"), i), R.size); }
	for (int32 i = 0; i < jaw::Sim::MaxSharks; ++i)
	{
		V3 At(0.f, -999.f, 0.f); float Size = 1.f, Heading = 1.f;
		if (i < static_cast<int32>(S.sharks.size()) && !S.sharks[i].stomped)
		{
			const jaw::Shark& Q = S.sharks[i]; At = Q.p; Heading = Q.dir(); Size = Q.kind == jaw::Kind::Meg ? 3.1f : 1.15f * Q.size;
			if (Q.warn && (Q.kind == jaw::Kind::Leaper || Q.kind == jaw::Kind::Meg)) Size = -Size;
		}
		WaterMat->SetVectorParameterValue(Name(TEXT("SP"), i), Pack(At)); WaterMat->SetScalarParameterValue(Name(TEXT("SS"), i), Size); WaterMat->SetScalarParameterValue(Name(TEXT("SD"), i), Heading);
	}
}

void AJawWorld::ShowSpray()
{
	FJawCore& C = *Core; const jaw::Spray& Fx = C.Spray; FJawCore::FGrid& G = C.SprayGrid; FJawCore::FGrid& H = C.SheetGrid;
	for (int32 i = 0; i < G.P.Num(); ++i)
	{
		const jaw::Spray::Corner& Q = Fx.corners[i]; G.P[i] = Spot(Q.p); G.N[i] = FVector::UpVector; G.A[i] = FVector2D(Q.u, Q.v); G.B[i] = FVector2D(Q.r1, Q.r2); G.C[i] = FVector2D(Q.drop, Q.alpha); G.Color[i] = Paint(Q.color);
	}
	FJawCore::Push(*SprayMesh, G, Fx.cornerIndex);
	for (int32 i = 0; i < H.P.Num(); ++i)
	{
		const jaw::Spray::SheetPoint& Q = Fx.sheet[i]; H.P[i] = Spot(Q.p); H.N[i] = FVector::UpVector; H.A[i] = FVector2D(Q.along, Q.up); H.B[i] = FVector2D(Q.age, Q.strength);
	}
	FJawCore::Push(*SheetMesh, H, Fx.sheetIndex);
}
