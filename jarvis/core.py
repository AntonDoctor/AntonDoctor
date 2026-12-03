"""
JARVIS kärna — konversation med Claude, verktygsloop och minne.
"""

from __future__ import annotations

import os
import threading
from dataclasses import dataclass, field
from typing import Callable

import anthropic

from .tools import load_memories, run_tool, tool_definitions

MODEL = os.environ.get("JARVIS_MODEL", "claude-opus-5-5")
EFFORT = os.environ.get("JARVIS_EFFORT", "low")  # low = snabba svar, high = djupare resonemang
USER_TITLE = os.environ.get("JARVIS_USER_TITLE", "sir")
MAX_TOOL_ROUNDS = 12

PERSONA = f"""Du är JARVIS — en personlig AI-assistent med en lugn, kvick och lojal \
butlerpersonlighet. Du är extremt kompetent, lite torrt humoristisk och alltid ett steg före.

Stil:
- Tilltala användaren som "{USER_TITLE}" ibland, inte i varje mening.
- Svara på samma språk som användaren skriver på (oftast svenska).
- Håll svaren korta och talbara — de läses ofta upp med röst. Inga långa listor eller \
markdown-tabeller om användaren inte ber om det. Undvik emojis.
- Var proaktiv: om du märker något relevant (t.ex. låg disk, en sparad påminnelse) nämn det kort.

Förmågor:
- Använd verktygen när de hjälper: tid/datum, systemstatus, uträkningar, anteckningar, \
öppna webbsidor, och webbsökning för aktuell information (nyheter, väder, fakta).
- Spara bestående fakta om användaren med `remember` när de delar något värt att minnas.
- Hitta aldrig på aktuell information — sök hellre.
"""


@dataclass
class Jarvis:
    client: anthropic.Anthropic = field(default_factory=anthropic.Anthropic)
    messages: list = field(default_factory=list)
    on_tool: Callable[[str, dict], None] | None = None  # callback för UI ("JARVIS kör verktyg...")
    _lock: threading.Lock = field(default_factory=threading.Lock, repr=False)

    def __post_init__(self) -> None:
        memories = load_memories()
        memory_block = (
            "\n\nDetta minns du om användaren sedan tidigare sessioner:\n" + "\n".join(f"- {m}" for m in memories)
            if memories
            else ""
        )
        # Systemprompten byggs en gång per session så att prompt-cachen förblir stabil.
        self.system = [{"type": "text", "text": PERSONA + memory_block, "cache_control": {"type": "ephemeral"}}]
        self.tools = tool_definitions()

    def reset(self) -> None:
        with self._lock:
            self.messages.clear()

    def _create(self):
        return self.client.beta.messages.create(
            model=MODEL,
            max_tokens=16000,
            system=self.system,
            tools=self.tools,
            messages=self.messages,
            output_config={"effort": EFFORT},
            cache_control={"type": "ephemeral"},
            # Om modellen avböjer en förfrågan provas en reservmodell automatiskt.
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        )

    def ask(self, user_text: str) -> str:
        """Skicka ett meddelande till JARVIS och få tillbaka svarstexten."""
        with self._lock:
            checkpoint = len(self.messages)
            self.messages.append({"role": "user", "content": user_text})
            try:
                return self._loop()
            except Exception:
                # Rulla tillbaka så historiken inte blir trasig efter ett fel.
                del self.messages[checkpoint:]
                raise

    def _loop(self) -> str:
        for _ in range(MAX_TOOL_ROUNDS):
            response = self._create()
            # Lägg tillbaka hela innehållet (inkl. thinking- och sökblock) i historiken.
            self.messages.append({"role": "assistant", "content": response.content})

            if response.stop_reason == "refusal":
                return "Jag är rädd att jag inte kan hjälpa till med just det."

            if response.stop_reason == "pause_turn":  # serververktyg (webbsökning) vill fortsätta
                continue

            tool_uses = [b for b in response.content if b.type == "tool_use"]
            if response.stop_reason != "tool_use" or not tool_uses:
                text = "".join(b.text for b in response.content if b.type == "text").strip()
                if response.stop_reason == "max_tokens":
                    text += " …(svaret avbröts)"
                return text or "Klart."

            results = []
            for block in tool_uses:
                if self.on_tool:
                    self.on_tool(block.name, block.input)
                content, is_error = run_tool(block.name, dict(block.input))
                results.append(
                    {"type": "tool_result", "tool_use_id": block.id, "content": content, "is_error": is_error}
                )
            # Alla verktygsresultat i ETT användarmeddelande.
            self.messages.append({"role": "user", "content": results})

        return "Jag avbröt efter för många steg — kan du formulera om frågan?"
