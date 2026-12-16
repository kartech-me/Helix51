# 🧬 Helix51 — Project Context & Handoff Guide

This document preserves the complete engineering context, scientific domain logic, architectural decisions, and current state of **Helix51** to allow seamless handoff and continuation on any computer with Google Antigravity.

---

## 1. Executive Summary
- **Application**: Helix51 (Molecular Biology Suite)
- **Status**: Production-ready local web application (100% offline, zero external dependencies).
- **Test Suite**: 31/31 automated unit tests passing (`npm test`).
- **Platforms**: Windows (`run-helix51.bat`, `run-helix51.ps1`), macOS / MacBook (`run-helix51.command`, `run-helix51.sh`), and Linux.

---

## 2. Key Features Implemented

### A. Restriction Enzyme Analysis & Plasmid Map Visualization
- Comprehensive database of 50+ commercial endonucleases.
- **Interactive Pan & Zoom Engine**:
  - Mouse wheel zoom (0.4x to 6.0x) anchored at cursor.
  - Floating controls overlay: Zoom in, Zoom out, Fit/Reset, Pan tool vs Select tool toggle.
  - Keyboard shortcuts (`+`, `-`, `0`, `Escape`, `Space` pan).
- **Staggered Leader Lines (Variable Line Lengths)**:
  - 4 tiered leader line lengths ($26\text{px}$, $48\text{px}$, $70\text{px}$, $92\text{px}$) with horizontal alignment shelves.
  - Angular fan-out relaxation eliminating label overlap in dense clusters (MCS).
  - Co-localized sites at the exact same nucleotide receive different tiers so their lines never overlap.
- **High-Clarity Hover Inspection**:
  - Hovering over any site dims all other enzyme sites to 20% opacity.
  - Line thickens, illuminates, and pulses with a cut dot on the plasmid backbone.
  - Rich cluster-aware tooltip displays recognition pattern, overhang, methylation, and all co-localized sites within $\pm 25\text{ bp}$.
- Categorization by frequency:
  - **Single Cutters (1-Cut / Unique)**
  - **Double Cutters (2-Cut)**
  - **Triple Cutters (3-Cut)**
  - **Multi-Cutters (4+ Cuts)**
  - **Non-Cutters (0-Cut)**
- Categorization by recognition sequence: **4-bp**, **6-bp**, and **8-bp (Rare)** cutters.
- Categorization by overhang: **Blunt**, **5' Sticky Overhangs**, **3' Sticky Overhangs**, and **Type IIS**.
- Dynamic enzyme selector on main toolbar synchronizes cut markers across both the Circular Plasmid Map and the Dual-Strand Sequence Editor.

### B. Sequence Editor & Reading Frame Translation
- Dual-strand DNA sequence visualization ($5' \rightarrow 3'$ forward and $3' \rightarrow 5'$ reverse complement).
- **Synchronized Map-to-Sequence Auto-Scroll Navigation**:
  - Selecting any sequence region on the Map View (drag selection, enzyme site click, or feature click) and switching to Sequence View automatically scrolls to and centers that exact nucleotide span in the viewport.
  - Flashes a smooth orientation pulse (`nav-highlight-pulse`) on the targeted 60-base block row so the user immediately identifies the selected region.
  - Double-clicking any feature arc or restriction site in Map View instantly navigates to Sequence View centered on that feature or cut site.
- Full reading frame support:
  - Frame +1 only
  - Concurrent **Frames +1 & +2 (Frame Shift)** visualization with distinct color coding
  - All 3 Forward Frames (+1, +2, +3)
  - All 6 Reading Frames (+1..+3, -1..-3)
- **Three-Letter Amino Acid Codon Display (SnapGene Parity)**:
  - Instant toggle between 1-letter (`M`, `A`, `L`) and 3-letter (`Met`, `Ala`, `Leu`) codon translations.
  - Aligns cleanly with underlying 3-base codons.
- **Synchronized Amino Acid & Codon Selection**:
  - Clicking a single amino acid highlights its 3 constituent DNA codon nucleotides across both strands.
  - Dragging across multiple amino acids smoothly selects the entire spanned coding sequence.
- Smooth unconstrained scrolling navigation (mouse wheel, trackpad, arrow keys, page up/down, home/end).
- Live in-line nucleotide editing with IUPAC validation.
- **Consolidated "📋 COPY ▾" Toolbar Menu**:
  - Frees up significant horizontal toolbar space by combining copy operations into a single sleek dropdown:
    1. **1. DNA 5' → 3' Forward**: Forward strand DNA.
    2. **2. DNA 3' → 5' Reverse**: Reverse complementary DNA.
    3. **3. Amino Acid Single Digit**: 1-letter peptide sequence.
    4. **4. Amino Acid 3 Letter Comma Separated**: Formatted 3-letter codon translations.
  - Automatically targets selected region (or full plasmid if nothing selected) and displays a non-blocking toast notification.

### C. Molecular Cloning Studio
- **Gibson Assembly (Isothermal Homology-based Cloning)**:
  - Terminal sequence homology overlap detection (15–45 bp).
  - Automated Gibson primer design generating forward and reverse primers with $5'$ vector homology extensions and insert annealing cores.
  - Homology junction analysis table.
  - One-click loading of recombinant plasmids into the workspace.
- **Anneal Oligos Cloning (CRISPR sgRNA & shRNA Guides)**:
  - Hybridization of top & bottom single-stranded oligos with custom 5' and 3' sticky overhangs.
  - One-click insertion into linearized CRISPR vectors (e.g., Cas9 PX459).
- **TA & TOPO Cloning**:
  - Simulates non-template Taq 3'-A overhang insertion into 3'-T overhang vectors (pGEM-T Easy / TOPO-TA) with forward and reverse orientation selection.
- **Restriction & Ligation**: Sticky and blunt end ligation with overhang compatibility checks.
- **Golden Gate Assembly**: Type IIS scarless cohesive-end modular assembly (BsaI, BsmBI, SapI).
- Smooth vertical scrolling on the cloning workspace.

### D. Epitope Tags, Cleavage Sites & Open Reading Frames (ORFs)
- **Epitope & Affinity Tags Library**:
  - 14 epitope tags: 6xHis, 8xHis, 10xHis, FLAG, HA, c-Myc, V5, Strep-Tag II, T7, VSV-G, S-Tag, AviTag, Glu-Glu, HSV.
  - 6 protease cleavage sites: TEV, Thrombin, Enterokinase, Factor Xa, PreScission (HRV 3C), Genenase I.
  - One-click codon-optimized insertion at cursor and automated whole-plasmid tag scanner.
- **Open Reading Frame (ORF) Analyzer**:
  - Scans all 6 reading frames with adjustable thresholds ($\ge 90, 150, 300, 600\text{ bp}$).
  - Computes peptide length and molecular weight in kDa.
  - Direct jump to sequence editor and one-click "Annotate as CDS" on plasmid map.

### E. Day & Night Themes (SnapGene Desktop Styling)
- **Day Mode (SnapGene Classic)**:
  - SnapGene signature blue header (`#0e639c`) and metallic silver/gray toolbars (`#f0f3f6`).
  - Standard nucleotide colors: Adenine (Green `#15803d`), Cytosine (Blue `#1d4ed8`), Guanine (Charcoal/Black `#111827`), Thymine (Red `#dc2626`).
  - Crisp white circular plasmid map canvas with dark slate backbone ring and crimson/red unique cut callouts.
  - Classic notebook-style bottom view tabs.
- **Night Mode (Dark Bio-Fluorescence)**:
  - Deep dark slate canvas (`#0b0f17`) with fluorescent nucleotides and glowing map.
- Instant theme toggle button with persistence in `localStorage`.

### F. Agarose Gel Electrophoresis
- Virtual transilluminator with logarithmic migration physics.
- 1 kb Plus and 100 bp DNA ladders.
- Multi-lane loading from restriction digests and PCR amplicons.

---

## 3. Directory Layout

```
Helix51/
├── .agents/
│   └── rules.md                  # Project rules automatically discovered by Antigravity
├── css/
│   ├── main.css                  # IDE layout, theme variables, buttons, tabs, tables
│   ├── plasmid-map.css           # SVG circular & linear map styling
│   ├── sequence-editor.css       # Dual-strand sequence, codon tracks, base colors
│   ├── views.css                 # Enzymes, features, primers, gel, cloning view styling
│   └── modals.css                # Feature modal, search drawer, network audit
├── docs/
│   └── helix51_report.md        # Reverse engineering report and biophysical specs
├── js/
│   ├── app.js                    # Application orchestrator & persistent theme switcher
│   ├── bio/                      # Pure biophysical algorithms & parsers
│   │   ├── cloning-engine.js     # Gibson, Anneal Oligos, TA cloning, restriction, Golden Gate
│   │   ├── dna-utils.js          # IUPAC, translation, GC%, MW, Nearest-Neighbor, ORFs
│   │   ├── fasta-parser.js       # Multi-record FASTA parser & exporter
│   │   ├── genbank-parser.js     # GenBank parser & round-trip generator
│   │   ├── peptide-tags.js       # Epitope tags & protease cleavage sites catalog
│   │   ├── primer-engine.js      # Primer design, Tm, and PCR simulation
│   │   ├── restriction-enzymes.js# 50+ enzyme library, cleavage sites, digest fragments
│   │   ├── sample-library.js     # Preloaded plasmids (pUC19, GFP, pCas9, BlueScribe)
│   │   └── snapgene-parser.js    # Native binary SnapGene .dna parser
│   ├── components/               # UI components
│   │   ├── cloning-view.js
│   │   ├── enzymes-view.js
│   │   ├── features-view.js
│   │   ├── gel-simulator.js
│   │   ├── network-audit.js
│   │   ├── plasmid-map.js
│   │   ├── primers-view.js
│   │   ├── search-panel.js
│   │   └── sequence-editor.js
│   └── state/
│       └── plasmid-state.js      # Central reactive observable state & undo/redo
├── test/                         # 6 automated test suites (31/31 passing)
│   ├── cloning.test.js
│   ├── dna-utils.test.js
│   ├── formats.test.js
│   ├── map-layout.test.js
│   ├── primer-engine.test.js
│   └── restriction-enzymes.test.js
├── index.html                    # Desktop IDE single-page application
├── package.json                  # NPM metadata & test command
├── README.md                     # Full user documentation & Mac/Windows setup
├── run-helix51.bat              # Windows batch launcher
├── run-helix51.ps1              # Windows PowerShell launcher
├── run-helix51.command          # macOS Finder double-click launcher
├── run-helix51.sh               # macOS / Linux terminal launcher
└── server.js                     # Local loopback (127.0.0.1) server with strict CSP
```

---

## 4. How to Continue Directly in Antigravity on Another Computer

1. **Copy the `Helix51` folder** to the target computer.
2. **Open the folder in Antigravity**:
   - In Antigravity IDE: **File $\rightarrow$ Open Folder...** and select the `Helix51` folder.
   - In Antigravity 2.0: Click **Projects $\rightarrow$ Open Project** and select `Helix51`.
3. Antigravity will automatically detect `.agents/rules.md` and `PROJECT_CONTEXT.md`.
4. Open the chat panel and type:
   > "I've loaded the Helix51 project. Run the tests to verify the setup and let's continue."
   The Antigravity agent will run `npm test` (all 31 tests pass) and be completely oriented to continue adding features!
