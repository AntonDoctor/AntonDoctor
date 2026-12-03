# JARVIS — personlig AI-assistent

En röststyrd AI-assistent i Iron Man-anda, byggd på Claude (Anthropic).

![JARVIS HUD](hud-screenshot.png)

## Funktioner

- **Holografisk HUD** i webbläsaren med animerad reaktor
- **Röst in och ut**: klicka på reaktorn, tryck på 🎙 eller håll ned **mellanslag** för att prata. JARVIS svarar med röst (Chrome/Edge rekommenderas).
- **Väckningsord**: kryssa i "Lyssna alltid" och säg *"Jarvis, vad är klockan?"*
- **Webbsökning** efter aktuell information (nyheter, väder, fakta)
- **Långtidsminne**: JARVIS minns saker om dig mellan sessioner (`~/.jarvis/memory.json`)
- **Anteckningar**, **systemstatus** (CPU, RAM, disk, batteri), **uträkningar**, **öppna webbsidor**
- **Terminalläge** för den som föredrar text

## Kom igång

```bash
pip install -r jarvis/requirements.txt
# Lägg din API-nyckel i .env i projektroten:
#   ANTHROPIC_API_KEY=sk-ant-...
python -m jarvis           # öppnar HUD:en på http://127.0.0.1:8765
python -m jarvis --cli     # eller kör i terminalen
```

En API-nyckel skapar du på https://console.anthropic.com.

## Inställningar (miljövariabler / .env)

| Variabel | Standard | Beskrivning |
|---|---|---|
| `JARVIS_MODEL` | `claude-opus-5-5` | Vilken Claude-modell som används |
| `JARVIS_EFFORT` | `low` | `low` ger snabba svar, `medium`/`high` ger djupare resonemang |
| `JARVIS_USER_TITLE` | `sir` | Hur JARVIS tilltalar dig |
| `JARVIS_HOME` | `~/.jarvis` | Var minne och anteckningar sparas |

## Bygg ut JARVIS

Lägg till ett nytt verktyg i `jarvis/tools.py`: skriv en funktion och registrera den i `TOOLS`
med ett schema. Claude börjar använda det automatiskt.

## Filer

- `core.py`: konversation, verktygsloop och personlighet
- `tools.py`: lokala verktyg och minne
- `server.py` + `static/hud.html`: webb-HUD:en (lyssnar bara på din egen dator)
- `cli.py`: terminalläget
