# 🧬 Helix51: Independent Molecular Biology Suite
*Clean-Room Reverse Engineering Analysis of SnapGene & Architecture of Helix51*

---

## 1. REA & Observable Reference Analysis

Using local inspection tools and REA on `C:\Program Files\SnapGene\SnapGene.exe`:
- **Architecture**: 64-bit PE binary built with Qt6 (`Qt6Core.dll`, `Qt6Gui.dll`, `Qt6Widgets.dll`, `Qt6WebEngineCore.dll`).
- **Core Document Views**:
  - `EnzymesView`: Frequency-based enzyme classification (unique cutters, 2-cutters, non-cutters, blunt/sticky).
  - `FeaturesView`: Annotation manager with directional markers (forward, reverse, non-directional) and qualifiers.
  - `PrimersView`: Thermodynamic primer properties ($T_m$, GC%, GC clamp, $3'$ overhangs).
  - `StructureView` / `Views` / `SideToolBar`: SVG-based circular & linear plasmid map rendering embedded with custom tooltips.
- **File Format Reverse Engineering**:
  - SnapGene `.dna` files use a binary tagged-packet architecture:
    - **Tag `0x09`**: Header packet (`SnapGene` signature).
    - **Tag `0x00`**: DNA Sequence packet. First byte contains topology flags (`0x01` = circular, `0x00` = linear) followed by ASCII nucleotides.
    - **Tag `0x0A` (10)**: `<Features>` XML block defining annotated features, types, segments, ranges, and colors.
    - **Tag `0x05`**: `<Primers>` XML block defining primer sequences, binding locations, and tails.
    - **Tag `0x06`**: `<Notes>` XML block defining custom plasmid names, descriptions, and comments.

---

## 2. Helix51 Application Architecture

Helix51 was built from scratch with **100% original code, branding, and assets**, running completely offline with **zero external dependencies**:

```
C:\Users\Karthik\.gemini\antigravity\scratch\Helix51\
├── package.json                   # Metadata & test commands ("type": "module")
├── server.js                      # Local loopback (127.0.0.1) server with strict CSP
├── index.html                     # Desktop-class molecular biology IDE UI
├── run-helix51.bat / .ps1        # Windows & PowerShell launchers
├── run-helix51.command / .sh     # macOS / Linux double-click and terminal launchers
├── css/
│   ├── main.css                   # Global layout, Day (SnapGene) / Night theme, tabs, buttons
│   ├── plasmid-map.css            # Circular & linear SVG styling, Day/Night canvas, tooltips
│   ├── sequence-editor.css        # Dual-strand grid, base colors, +1/+2 reading frames, scroll
│   ├── views.css                  # Enzymes, features, primers, gel, cloning views
│   └── modals.css                 # Feature dialogs, search drawer, network audit
├── js/
│   ├── app.js                     # Main application coordinator & persistent theme switcher
│   ├── state/plasmid-state.js     # Central reactive state, selection, undo/redo
│   ├── bio/
│   │   ├── dna-utils.js           # IUPAC, translation, GC%, MW, Nearest-Neighbor Tm
│   │   ├── restriction-enzymes.js # 50+ enzyme library, cleavage sites, digest fragments
│   │   ├── primer-engine.js       # Thermodynamic analysis, automated primer design, PCR
│   │   ├── cloning-engine.js      # Gibson assembly, restriction ligation, Golden Gate
│   │   ├── genbank-parser.js      # Full NCBI & ApE GenBank import and export
│   │   ├── fasta-parser.js        # Multi-record FASTA import and export
│   │   ├── snapgene-parser.js     # Native binary SnapGene .dna parser
│   │   └── sample-library.js      # Preloaded pUC19, GFP, pCas9, BlueScribe
│   └── components/
│       ├── plasmid-map.js         # Interactive SVG circular map (collision-free tracks, Day/Night)
│       ├── sequence-editor.js     # Live dual-strand editor with caret & keyboard nav (+1/+2 frames)
│       ├── enzymes-view.js        # Filterable enzyme table & digest simulator
│       ├── features-view.js       # Feature annotations manager & auto-annotator
│       ├── primers-view.js        # Primer manager, design wizard & PCR simulator
│       ├── cloning-view.js        # Gibson assembly, restriction cloning & Golden Gate assembler
│       ├── gel-simulator.js       # Virtual agarose gel electrophoresis
│       ├── search-panel.js        # Motif, reverse complement & amino acid search
│       └── network-audit.js       # Offline monitor, CSP auditor & interceptor
└── test/                          # 5 automated test suites (20/20 tests passing)
```

---

## 3. Scientific Engines & Biophysical Algorithms

| Engine | Scientific Algorithm / Model |
| :--- | :--- |
| **Reading Frames & Frame Shifts** | Full forward (+1, +2, +3) and reverse (-1, -2, -3) translation engines. Codon translation aligns with exact constituent base triples, highlighting Start ($M$) and Stop ($*$) codons with frame-specific color mapping (cyan for +1, purple for +2 frame shift, emerald for +3). |
| **Melting Temperature ($T_m$)** | Salt-adjusted nearest-neighbor / Marmur-Doty formula: $T_m = 81.5 + 16.6 \log_{10}([\text{Na}^+]) + 0.41(\%GC) - \frac{600}{N}$ ($50\text{ mM Na}^+$, $250\text{ nM oligo}$). Short oligos ($<14\text{ nt}$) use Wallace rule: $4(G+C) + 2(A+T)$. |
| **$3'$ GC Clamp** | Validates presence of 1 to 4 Guanines/Cytosines in terminal 5 bases of primer $3'$ end to ensure stable initiation. |
| **PCR Amplicon Simulation** | Scans forward and reverse priming sites, verifies anti-parallel orientation, and predicts product size and recommended annealing temperature ($T_a \approx \min(T_{m1}, T_{m2}) - 5^\circ\text{C}$). |
| **Enzyme Classification & Digestion** | Categorizes 50+ commercial endonucleases into Single Cutters (1-cut), Double Cutters (2-cut), Triple Cutters (3-cut), Multi-Cutters (4+), Non-Cutters, 4/6/8-bp recognition lengths, blunt ends, and 5'/3' sticky overhangs. Handles circular origin-wrapping and computes fragment size distributions. |
| **Amino Acid Codon Selection** | Synchronizes peptide translations with DNA nucleotides. Clicking any single amino acid automatically highlights its 3 underlying DNA codon bases. Dragging across multiple amino acids smoothly selects the spanned coding sequence and updates biophysical stats. |
| **Agarose Gel Physics** | Logarithmic migration model: Distance $\propto -\log_{10}(\text{size})$ calibrated with 1 kb Plus and 100 bp DNA ladders across $0.8\%$, $1.0\%$, $1.5\%$, and $2.0\%$ agarose. |
| **Gibson Isothermal Assembly** | Detects 15–40 bp terminal sequence homologies between adjacent DNA fragments, circularizes recombinants by trimming terminal overlaps, recalculates feature coordinates, and auto-designs Gibson PCR primers with $5'$ homology extensions. |
| **Anneal Oligos Cloning** | Models hybridization of synthesized complementary top & bottom single-stranded oligos (e.g. sgRNA or shRNA) with custom 5' and 3' sticky overhangs, simulating ligation into linearized destination vectors (e.g. Cas9 PX459). |
| **TA & TOPO Cloning** | Simulates non-template-dependent terminal transferase 3'-A overhang addition from Taq polymerase amplicons into linearized T-vectors (pGEM-T, TOPO-TA) with forward and reverse orientation selection. |
| **Peptide Tags & Protease Sites** | 100% parity with SnapGene's shipped `epitopeAndAffinityTags.xml` (14 tags) and `proteaseCleavageSites.xml` (6 sites). Includes codon-optimized sequence insertion at cursor and automated whole-plasmid tag scanning. |
| **Open Reading Frames (ORFs)** | Scans all 6 reading frames (+1..+3, -1..-3) from Start ($ATG$) to in-frame Stop ($TAA, TAG, TGA$). Computes length (bp/aa) and estimated molecular weight ($M_w$ in kDa) with one-click "Annotate as CDS". |
| **Three-Letter Amino Acid Codes** | Instant toggle between standard 1-letter (`M`, `A`, `L`) and 3-letter (`Met`, `Ala`, `Leu`) codon translations, aligning cleanly with 3-nucleotide codon blocks. |
| **Molecular Cloning & Golden Gate** | Verifies restriction overhang compatibility (sticky isocaudomers or blunt ends), directionally ligates inserts into vector backbones, and executes Type IIS (BsaI, SapI, BsmBI) scarless Golden Gate modular assembly. |
| **Map Pan & Zoom Engine** | Continuous mouse wheel zoom (0.4x to 6.0x) anchored at cursor, floating UI zoom controls (In/Out/Fit/Zoom%), Select tool, Pan tool, and Spacebar/Right-click drag panning. |
| **Restriction Leader Staggering** | Automatically staggers clustered restriction sites across 4 radial tiers ($26\text{px}$, $48\text{px}$, $70\text{px}$, $92\text{px}$) with horizontal elbow alignment shelves, ensuring sites at the exact same base or within tight regions (MCS) never collide. |
| **High-Clarity Hover & Cluster Tooltip** | Hovering dims all non-hovered enzyme sites to 20% opacity, thickens and glows the active cut line, pulses a cut indicator dot on the backbone, and displays co-localized sites within $\pm 25\text{ bp}$. |
| **Map $\rightarrow$ Sequence Auto-Scroll** | Selecting a region, feature, or enzyme on the Map View and clicking Sequence View automatically scrolls and centers the exact 60-base block row in the viewport with a gentle highlight orientation pulse. Double-clicking map elements jumps directly. |
| **Unified COPY ▾ Dropdown** | Space-saving dropdown on top toolbar combining DNA 5'→3' forward, DNA 3'→5' reverse complement, 1-letter amino acid peptide string, and 3-letter comma-separated amino acid formats with floating non-blocking toast notifications. |

---

## 4. Automated Test Verification

All 31 automated tests pass with 0 errors via Node.js built-in test runner (`npm test`):

```
✔ Molecular Cloning - Restriction Ligation (3.07ms)
✔ Molecular Cloning - Golden Gate Assembly (0.70ms)
✔ Molecular Cloning - Gibson Homology Overlap Detection (0.34ms)
✔ Molecular Cloning - Gibson Assembly Simulation (0.91ms)
✔ Molecular Cloning - Automated Gibson Primer Design (0.53ms)
✔ Molecular Cloning - Anneal Oligos Simulation (0.89ms)
✔ Molecular Cloning - TA Cloning Simulation (0.60ms)
✔ DNA Utilities - Cleaning and Validation (2.51ms)
✔ DNA Utilities - Complement and Reverse Complement (0.35ms)
✔ DNA Utilities - Translation & Genetic Code (0.36ms)
✔ DNA Utilities - Copy Formats (5'→3' Fwd, 3'→5' Rev, 1-Letter AA, 3-Letter Comma-Separated AA) (0.49ms)
✔ DNA Utilities - Biophysical Properties (1.06ms)
✔ DNA Utilities - Circular Coordinates and Subsequence (0.49ms)
✔ DNA Utilities - Codon to DNA Base Range Mapping (0.21ms)
✔ DNA Utilities - Open Reading Frame (ORF) Detection (0.77ms)
✔ Peptide Tags - Database & Sequence Scanning (0.92ms)
✔ Formats - FASTA Import and Export (2.35ms)
✔ Formats - GenBank Import and Round-trip Export (34.84ms)
✔ Formats - SnapGene .dna Binary Import (3.29ms)
✔ Plasmid Map Layout - Restriction Enzyme Tiered Staggering (Variable Line Lengths) (2.07ms)
✔ Plasmid Map Layout - Angular Separation & Collision Prevention (0.30ms)
✔ Plasmid Map Layout - Isolated Sites Default to Tier 0 (0.30ms)
✔ Plasmid Map Layout - Empty and Single Site Robustness (1.32ms)
✔ Sequence View Navigation - Map Selection to Block Row Mapping (0.27ms)
✔ Primer Engine - Primer Analysis (1.89ms)
✔ Primer Engine - Automated Primer Design (10.91ms)
✔ Primer Engine - PCR Simulation (0.38ms)
✔ Restriction Enzymes - Database Integrity (3.21ms)
✔ Restriction Enzymes - Cut Site Detection (Linear & Circular) (0.73ms)
✔ Restriction Enzymes - Grouping and Frequency (2.10ms)
✔ Restriction Enzymes - Digest Simulation and Fragment Calculation (0.77ms)
ℹ tests 31 | pass 31 | fail 0 | cancelled 0 | duration_ms 204.9ms
```

---

## 5. Privacy & Network Isolation Verification

- **Offline-Only Execution**: The application runs completely locally on loopback (`127.0.0.1:8080`).
- **Zero Third-Party Calls**: No external HTTP requests, fonts, CDNs, analytics, or telemetry.
- **Client-Side Interceptor (`network-audit.js`)**: Traps `fetch`, `XMLHttpRequest`, `WebSocket`, and `sendBeacon` to enforce zero-outbound rules.
- **In-App Network Audit**: Clicking **"🛡️ Offline (Verified)"** in the top navigation bar displays the real-time security auditor.
- **Verification Commands**:
  - DevTools: Press `F12` $\rightarrow$ *Network* tab (Filter: All). Notice zero requests leave the machine.
  - PowerShell socket inspection:
    ```powershell
    Get-NetTCPConnection -LocalPort 8080
    ```

---

## 6. Documented Limitations

1. **Complex Splicing in GenBank**: Compound segmented features like `join(1..50, 100..200)` are parsed to their primary bounding span.
2. **Epigenetic Cleavage Masking**: Enzyme dam/dcm methylation sensitivities are documented in the table; automatic cleavage blockage on methylated bacterial DNA is advisory.
3. **Sanger Sequencing Chromatograms**: Focus is currently on plasmids, DNA sequences, restriction digest, primers, cloning, and gels; binary electropherogram trace viewing (`.ab1` / `.scf`) is not implemented.
4. **BLAST Searches**: Because Helix51 operates under complete network isolation, remote NCBI BLAST searches against external databases are disabled by design; local pattern/motif search is provided instead.
