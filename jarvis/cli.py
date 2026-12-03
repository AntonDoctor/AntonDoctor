"""JARVIS i terminalen."""

import anthropic

from .core import Jarvis

CYAN, DIM, RESET = "\033[96m", "\033[2m", "\033[0m"


def run_cli() -> None:
    jarvis = Jarvis(on_tool=lambda name, _: print(f"{DIM}  ⟳ {name}…{RESET}"))
    print(f"{CYAN}JARVIS online.{RESET} Skriv 'avsluta' för att stänga, 'rensa' för ny konversation.\n")
    while True:
        try:
            text = input("Du › ").strip()
        except (EOFError, KeyboardInterrupt):
            print()
            break
        if not text:
            continue
        if text.lower() in {"avsluta", "exit", "quit"}:
            break
        if text.lower() in {"rensa", "reset"}:
            jarvis.reset()
            print(f"{DIM}Konversationen rensad.{RESET}\n")
            continue
        try:
            print(f"{CYAN}JARVIS ›{RESET} {jarvis.ask(text)}\n")
        except anthropic.AuthenticationError:
            print("Ogiltig API-nyckel — kontrollera ANTHROPIC_API_KEY i .env.\n")
        except anthropic.APIConnectionError:
            print("Ingen anslutning till Anthropic — kontrollera internet.\n")
        except anthropic.APIStatusError as e:
            print(f"API-fel ({e.status_code}): {e.message}\n")
    print(f"{CYAN}JARVIS offline. Ha en fin dag.{RESET}")
