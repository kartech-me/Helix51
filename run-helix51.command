#!/bin/bash
# ==============================================================================
# Helix51 Double-Click Launcher for macOS Finder
# ==============================================================================
DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"
chmod +x "$DIR/run-helix51.sh"
"$DIR/run-helix51.sh"
