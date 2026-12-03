"""
Starta JARVIS:

    python -m jarvis          # webb-HUD med röst (öppnas i webbläsaren)
    python -m jarvis --cli    # i terminalen
"""

import argparse

from dotenv import load_dotenv

load_dotenv()


def main() -> None:
    parser = argparse.ArgumentParser(prog="jarvis", description="JARVIS — personlig AI-assistent")
    parser.add_argument("--cli", action="store_true", help="kör i terminalen istället för webb-HUD")
    parser.add_argument("--port", type=int, default=8765, help="port för webb-HUD (standard 8765)")
    parser.add_argument("--no-browser", action="store_true", help="öppna inte webbläsaren automatiskt")
    args = parser.parse_args()

    if args.cli:
        from .cli import run_cli

        run_cli()
    else:
        from .server import run_server

        run_server(port=args.port, open_browser=not args.no_browser)


if __name__ == "__main__":
    main()
