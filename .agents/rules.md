# Helix51 — Antigravity Agent Guidelines & Project Context

## Project Overview
Helix51 is an independent, 100% offline molecular biology suite engineered using native Web Standards (ES Modules, SVG, HTML5 Canvas) and zero external runtime dependencies. It serves as an alternative to commercial tools like SnapGene.

## Mandatory Constraints & Privacy
- **Strict Network Isolation**: The application must remain 100% offline. Zero telemetry, zero analytics, zero external network calls, and no remote CDNs or third-party APIs.
- **Loopback Only**: Server binds exclusively to `127.0.0.1:8080` with strict Content Security Policy (CSP).
- **Zero Native Dependencies**: Must run out of the box using standard Node.js built-ins (`node:http`, `node:test`, `node:assert`, `node:fs`).

## Tech Stack & Architecture
- **Backend / Server**: `server.js` (Node.js HTTP server on loopback, Content Security Policy).
- **Frontend Core**: `index.html`, `css/main.css`, `css/plasmid-map.css`, `css/sequence-editor.css`, `css/views.css`, `css/modals.css`.
- **Bioinformatics Engines (`js/bio/`)**:
  - `dna-utils.js`: IUPAC, complement/reverse-complement, 6-frame translation, $T_m$, MW, GC%.
  - `restriction-enzymes.js`: 50+ commercial endonuclease database, cleavage offset calculation, digest simulator.
  - `primer-engine.js`: Thermodynamic nearest-neighbor primer designer, PCR simulation.
  - `cloning-engine.js`: Gibson assembly (isothermal), restriction & ligation, Type IIS Golden Gate.
  - `genbank-parser.js`, `fasta-parser.js`, `snapgene-parser.js`: Formats import/export.
- **UI Components (`js/components/`)**:
  - `plasmid-map.js`: Interactive circular and linear SVG plasmid map with collision-free feature tracks, Day/Night theme adaptability, and enzyme filtering.
  - `sequence-editor.js`: Dual-strand editor with live editing, smooth scrolling, +1/+2/+3 multi-frame translations, and synchronized amino acid codon selection.
  - `enzymes-view.js`: Searchable, filterable restriction enzyme table (Single, Double, Triple, Multi, Non-cutters, 4/6/8-bp, Blunt, Sticky, Type IIS).
  - `cloning-view.js`: Gibson assembly studio, restriction cloning, and Golden Gate modular assembly with smooth scrollbars.
  - `gel-simulator.js`: Virtual agarose gel electrophoresis with 1 kb Plus and 100 bp ladders.
  - `primers-view.js`: Oligo designer and PCR simulator.
  - `features-view.js`: Annotation manager and auto-annotator.
  - `network-audit.js`: Offline audit inspector.

## Verification & Testing
- Run test suite with: `npm test` (uses Node.js built-in test runner `node --test test/*.test.js`).
- Always ensure all unit tests pass before and after making modifications.
