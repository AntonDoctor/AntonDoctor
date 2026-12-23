# Jawbreak för Unreal Engine 5.9

Surfspelet med hajarna som ett C++-projekt för Unreal. Våg, hajar, surfare, stänk och ljud skapas av kod. Texturer och material skapas automatiskt första gången projektet öppnas.

## Kom igång

Du behöver Unreal Engine 5.9 och en C++-kompilator: Visual Studio med "Spelutveckling med C++" på Windows, eller Xcode på Mac.

1. Dubbelklicka på `Jawbreak.uproject`.
2. Svara **Yes** när Unreal frågar om modulen `Jawbreak` ska byggas.
3. Vänta tills det står `Jawbreak is ready. Press Play.` i **Output Log**. Första gången tar det en stund att kompilera shaders.
4. Tryck på **Play**.

## Kontroller

| Gör | Tangentbord | Handkontroll |
| --- | --- | --- |
| Uppför / nedför vågen | Vänster / höger eller A / D | Vänster spak |
| Pumpa fart | Upp eller W | Spak uppåt |
| Bromsa in i tuben | Ner eller S | Spak nedåt |
| Hoppa | Mellanslag | A / kryss |
| Paus, ljud av | P, M | Start |

## Var saker finns

| Fil | Innehåll |
| --- | --- |
| `Source/Jawbreak/Core/JawSim` | Reglerna: surfare, hajar, poäng, svårighet |
| `Source/Jawbreak/Core/JawWave` | Vågens form |
| `Source/Jawbreak/Core/JawShape` | Modellerna |
| `Source/Jawbreak/Core/JawSpray`, `JawSynth` | Stänk och ljud |
| `Source/Jawbreak/JawGame` | Kopplingen till Unreal: ljus, himmel, kamera, inmatning |
| `Source/Jawbreak/JawHud` | Text och menyer |
| `Shaders/*.hlsl`, `Content/Python/jaw_setup.py` | Materialen |

`Core` är ren C++ utan Unreal och kan kompileras och testas för sig. Ändra svårigheten i `direct` och `stepShark` i `JawSim.cpp`.

## Om något krånglar

- **Bygget misslyckas:** öppna `Saved/Logs/Jawbreak.log` eller bygg från Visual Studio och läs första felet.
- **"Materials are missing" i spelet:** sök efter `Jawbreak` i Output Log. Bygg om materialen genom att välja Python i loggens kommandorad och skriva `import jaw_setup; jaw_setup.build(True)`.
- **För ljust, för mörkt eller fel glöd:** ändra `AutoExposureBias` och `SetIntensity` i konstruktorn i `JawGame.cpp`, eller `GlowPower` i materialen.
- **Går långsamt:** sänk *Settings > Engine Scalability Settings* i editorn.

Typsnitt: Knewave och Barlow Condensed, licenser i `Content/Fonts`.
