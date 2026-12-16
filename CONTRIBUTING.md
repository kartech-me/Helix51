# Contributing to Helix51

Thank you for your interest in contributing to **Helix51** — dedicated to Dr. Rosalind Franklin and Photo 51!

## Core Principles

All contributions to Helix51 must respect these core architectural rules:

1. **100% Offline & Zero Telemetry**: Never add external network calls, CDNs, remote fonts, analytics, or third-party API requests.
2. **Zero External Dependencies**: Helix51 runs exclusively on standard browser APIs (ES Modules, SVG, HTML5 Canvas, CSS) and Node.js built-in modules (`node:http`, `node:fs`, `node:path`, `node:test`, `node:assert`). Do not introduce external `npm` runtime dependencies.
3. **Scientific Accuracy**: All biological algorithms (restriction cleavage geometry, primer thermodynamics, translation frames, cloning simulations, file parsers) should be verified with automated unit tests.
4. **Original Code**: All contributions must be original work compatible with the [MIT License](./LICENSE).

## Development Setup

```bash
git clone https://github.com/kartech-me/Helix51.git
cd Helix51

# No npm install needed — zero dependencies!
npm test      # Run all automated unit tests
npm start     # Start local server at http://127.0.0.1:8080
```

## Submitting Changes

1. Fork the repository and create a descriptive branch (`git checkout -b feat/your-feature`).
2. Implement your change and add or update unit tests in `test/`.
3. Run `npm test` and confirm every test passes.
4. Verify offline behavior in the browser (**Offline (Verified)** audit panel in the top navbar).
5. Open a Pull Request describing the scientific motivation, changes made, and how you tested them.
