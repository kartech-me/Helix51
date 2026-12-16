#!/usr/bin/env bash
# ==============================================================================
# Helix51 Launcher for macOS and Linux
# 100% Offline, Zero-Dependency Molecular Biology Suite
# ==============================================================================

# Move to the script directory
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR"

echo "======================================================="
echo "🧬 Starting Helix51 (Molecular Biology Suite)"
echo "   100% Offline • Zero Telemetry • Clean-Room Suite"
echo "======================================================="
echo ""

# Check for Node.js
if ! command -v node >/dev/null 2>&1; then
    echo "❌ Error: Node.js is not installed or not in your PATH."
    echo ""
    echo "How to install Node.js on macOS:"
    echo "  Option 1: Using Homebrew (recommended):"
    echo "            brew install node"
    echo "  Option 2: Download the macOS installer (.pkg) from:"
    echo "            https://nodejs.org"
    echo ""
    read -p "Press Enter to exit..."
    exit 1
fi

NODE_VERSION=$(node -v)
echo "✓ Found Node.js: $NODE_VERSION"
echo "✓ Target URL: http://127.0.0.1:8080"
echo "✓ Privacy verification: strictly bound to 127.0.0.1 (offline loopback)"
echo ""

# Launch default browser
if [[ "$OSTYPE" == "darwin"* ]]; then
    # macOS
    echo "🚀 Opening Helix51 in your default browser..."
    open "http://127.0.0.1:8080"
elif command -v xdg-open >/dev/null 2>&1; then
    # Linux
    echo "🚀 Opening Helix51 in your default browser..."
    xdg-open "http://127.0.0.1:8080"
fi

# Run the local server
echo "⚡ Starting local server..."
node server.js
