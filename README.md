# 🧬 Helix51 — Offline Molecular Biology Suite

> **Dedicated to Dr. Rosalind Franklin (1920–1958)**
>
> *Named in honor of **Photo 51** — the landmark X-ray diffraction photograph captured by Rosalind Franklin and Raymond Gosling at King's College London in May 1952 that revealed the helical structure of DNA.*

**Helix51** is an independent, professional, fully offline molecular biology application engineered for DNA sequence editing, circular plasmid mapping, restriction enzyme analysis & cut visualization, CRISPR gRNA design, Sanger `.ab1` chromatogram verification, thermodynamic primer design, PCR simulation, molecular cloning (Gibson, Golden Gate + 1-click domestication, SDM, Restriction-Ligation, Anneal Oligos, TA/TOPO), and virtual agarose gel electrophoresis.

### 🌐 Try Helix51 Live (Zero Install)
👉 **[Open Helix51 Live Web Workbench](https://kartech-me.github.io/Helix51/)** *(runs 100% client-side inside your browser — no account, no server uploads, and your DNA sequences never leave your machine!)*

---

## 🛡️ Mandatory Privacy & Network Isolation Architecture

Helix51 was built under strict privacy and network isolation requirements:
- **Zero Third-Party Communication**: Does not contact SnapGene, cloud servers, telemetry endpoints, or analytics services.
- **Zero External Dependencies**: Operates 100% on native Web Standards (ES Modules, SVG, HTML5 Canvas, Vanilla CSS) and Node.js built-ins (`node:http`, `node:test`, `node:assert`, `node:fs`).
- **Strict Content Security Policy (CSP)**:
  ```http
  Content-Security-Policy: default-src 'self' 'unsafe-inline' data:; connect-src 'self'; script-src 'self' 'unsafe-inline';
  ```
- **Built-in Network Isolation Interceptor**: Client-side monkey-patching of `window.fetch`, `XMLHttpRequest`, `WebSocket`, and `navigator.sendBeacon` automatically logs and aborts any outbound request to external hostnames.
- **Auditable**: Click **"🛡️ Offline (Verified)"** in the top navigation bar to open the real-time security auditor.

---

## ✨ Core Features & Workflows

### 1. Interactive Circular & Linear Plasmid Maps
- High-definition SVG rendering of double-stranded DNA plasmids.
- **Interactive Pan & Zoom Engine**:
  - **Smooth Mouse Wheel Zoom**: Zooms smoothly (0.4x to 6.0x) anchored directly to the mouse cursor position.
  - **Floating Zoom & Tool Controls**: On-canvas control pill featuring **Zoom In (`➕`)**, **Zoom Out (`➖`)**, **Zoom Percentage (`100%`)**, **Fit to Window (`⤢ Fit`)**, **Select Tool (`↖ Select`)**, and **Pan Tool (`✋ Pan`)**.
  - **Multiple Pan Modes**: Click-and-drag in Pan mode, `Space` + Left-Click drag, Middle-Click drag, or Right-Click drag anywhere on the canvas.
  - **Keyboard Shortcuts**: `+` / `=` to zoom in, `-` / `_` to zoom out, `0` / `Escape` to reset zoom and center, `Space` (hold) for temporary pan hand.
- **Collision-Free Staggered Restriction Enzyme Sites (Variable Line Lengths)**:
  - **4 Staggered Radial Tiers**: Clustered cut sites automatically alternate across 4 distinct line lengths ($26\text{px}$, $48\text{px}$, $70\text{px}$, $92\text{px}$) with horizontal elbow alignment shelves, ensuring sites at the exact same base or within tight regions (e.g. Multiple Cloning Sites / MCS) never collide.
  - **Angular Fan-Out Relaxation**: Multi-pass angular dispersion prevents label collisions while preserving true cut anchor positions on the plasmid backbone.
  - **Tick & Cut Indicator**: Precision circular ticks mark the exact nucleotide cleavage coordinate on the plasmid ring.
- **High-Clarity Hover & Cluster Inspection**:
  - **Selective Background Dimming**: Hovering over any enzyme line or label immediately dims all other non-hovered sites to 20% opacity, isolating the active site's trajectory from all visual clutter.
  - **Line & Label Highlight**: The active leader line thickens ($2.6\text{px}$), illuminates in vibrant accent color with a drop-shadow glow, and the label enlarges and turns bold.
  - **Backbone Cut Dot**: A pulsing illuminated indicator appears directly on the plasmid ring at the cleavage coordinate.
  - **Rich Cluster-Aware Tooltip**: Displays enzyme name, cut position, frequency badge (Single Cutter / Multi-cut), IUPAC recognition pattern with cleavage marker (e.g. `G^AATTC`), sticky/blunt overhang, methylation sensitivity, and an explicit list of all co-localized enzymes within $\pm 25\text{ bp}$.
  - **One-Click Jump**: Clicking any enzyme callout selects its exact recognition sequence across both strands in the Sequence Editor.
- **Concentric Collision-Free Feature Tracks**: Automatically stacks overlapping features on alternating inner/outer tracks with directional arrowheads.
- **Synchronized Selection**: Dragging on the circle highlights the exact sequence range in the sequence editor.

### 2. Synchronized DNA Sequence Editor
- Dual-strand view: $5' \rightarrow 3'$ forward strand and complementary $3' \rightarrow 5'$ reverse strand.
- **Synchronized Map $\rightarrow$ Sequence View Auto-Scroll**:
  - Selecting any sequence region on the **Map View** (via drag selection, enzyme cut callout click, or feature click) and switching to the **Sequence View** automatically scrolls the sequence editor to that exact nucleotide span.
  - Centers the target 60-base block row in the viewport and triggers a smooth orientation pulse (`.nav-highlight-pulse`).
  - **Quick Shortcut**: Double-clicking any feature arc or restriction enzyme site on the circular map instantly opens Sequence View centered on that feature or cut site.
- Nucleotide color-coding: Adenine (Green), Cytosine (Blue), Guanine (Amber), Thymine (Red).
- Coordinate ruler with base number ticks.
- **Selectable Reading Frames (+1 & +2 Frame Shifts)**:
  - **Frame +1 only**: standard reading frame starting at nucleotide 1.
  - **Frames +1 & +2**: concurrent visualization of standard and +1 frame-shift translations with distinct color coding (cyan vs purple).
  - **All 3 Forward Frames (+1, +2, +3)**: full forward reading frame analysis.
  - **All 6 Frames (+1..+3, -1..-3)**: complete forward and reverse complement translation tracks with Start ($M$) and Stop ($*$) highlights.
- **Three-Letter Amino Acid Codes (SnapGene Parity)**:
  - Instant toggle between 1-letter (`M`, `A`, `L`) and 3-letter (`Met`, `Ala`, `Leu`) amino acid codes.
  - Each 3-letter code is cleanly centered and aligned over its 3 underlying DNA codon bases.
- **Smooth Viewport & Keyboard Scrolling**:
  - Independent, unconstrained scrollbar with full mouse wheel, trackpad, and touch support.
  - `ArrowDown` / `ArrowUp`: moves cursor and smoothly scrolls by 60-base block rows.
  - `PageDown` / `PageUp`: jumps 360 bases up or down.
  - `Home` / `End`: jumps directly to beginning or end of plasmid sequence.
- **Synchronized Amino Acid & DNA Codon Selection**:
  - **Single Amino Acid Click**: Clicking any amino acid immediately highlights its 3 underlying DNA codon bases across both the forward and complementary strands.
  - **Running Over Amino Acids**: Dragging the mouse across multiple amino acids smoothly expands the selection across all spanned codons and their corresponding nucleotide sequences in real time.
- **Interactive Restriction Enzyme Recognition & Cut Site Inspector (Sequence Mode)**:
  - Clicking any enzyme badge (e.g. `↓ EcoRI`) highlights every DNA base making up its recognition sequence across both strands.
  - Draws live crimson cleavage bars (`▼` on `5'→3'`, `▲` on `3'→5'`) with a stepped bridge for `5'`/`3'` sticky overhangs or a straight vertical line for blunt ends (supporting Type II, 0-offset, degenerate IUPAC, Type IIS, and circular wrap-around sites).
  - Opens a floating **Cut Inspector Card** showing the color-coded cleavage diagram, resulting left & right sticky or blunt ends, overhang sequence, methylation sensitivity, and one-click recognition site selection.
- **In-line Nucleotide Editing**: Insert, delete, and overwrite bases with immediate IUPAC validation.
- **Find & Replace**: Regex, exact match, reverse-complement match, and amino acid peptide search.
- **Unified Toolbar "📋 COPY ▾" Multi-Format Dropdown**:
  - Replaces multiple separate buttons with a single space-saving dropdown on the top toolbar:
    1. **1. DNA 5' → 3' Forward**: Copies forward strand nucleotide sequence of the selected region (or full plasmid).
    2. **2. DNA 3' → 5' Reverse**: Copies the reverse complementary strand sequence.
    3. **3. Amino Acid Single Digit**: Translates and copies 1-letter peptide sequence (e.g. `MALW...`).
    4. **4. Amino Acid 3-Letter Comma Separated**: Formatted list of 3-letter amino acid codes separated by commas (e.g. `Met, Ala, Leu, Stop...`).
  - Includes a non-intrusive floating toast notification confirming the exact base/aa count and coordinate range copied.

### 3. Restriction Enzyme Analysis & Digestion
- Database of 50+ commercial endonucleases (Type II, Type IIS, 4-cutters, 6-cutters, 8-cutters).
- Support for degenerate IUPAC recognition sequences (e.g. $R, Y, S, W, K, M, B, D, H, V, N$).
- **Comprehensive Cut Frequency & Category Filters**:
  - **Single Cutters (1-Cut / Unique)** with live frequency badge counts.
  - **Double Cutters (2-Cut)** with live frequency badge counts.
  - **Triple Cutters (3-Cut)** with live frequency badge counts.
  - **Multi-Cutters (4+ Cuts)** with live frequency badge counts.
  - **Non-Cutters (0-Cut)** with live frequency badge counts.
  - **Sequence Length**: 4-bp cutters, 6-bp cutters, and 8-bp rare cutters.
  - **Overhangs**: Blunt cutters, 5' sticky overhangs, 3' sticky overhangs.
  - **Type IIS**: Scarless Golden Gate enzymes (BsaI, BsmBI, SapI, BbsI, AarI, PaqCI).
- **Toolbar Enzyme Filter**: Synchronized dropdown in the main toolbar allows instantly filtering cut markers on both the Circular Plasmid Map and Sequence Editor.
- **Virtual Digest Engine**: Calculates all resulting fragment lengths, cleavage coordinates, and sticky overhangs.

### 4. Primer Design & PCR Simulation
- **Thermodynamic Analysis**:
  - Melting temperature ($T_m$) using Nearest-Neighbor thermodynamics and salt-adjusted Marmur-Doty formulas.
  - GC% calculation and $3'$ end GC-clamp validation.
  - Self-dimer and hairpin risk heuristic scoring.
- **Automated Primer Designer**: Scans target regions and recommends thermodynamically matched primer pairs ($\Delta T_m \le 3^\circ\text{C}$).
- **Cloning Tails**: Append $5'$ restriction enzyme extension tails (EcoRI, BamHI, HindIII, BsaI) with clamp bases.
- **PCR Simulator**: Detects forward and reverse priming sites, checks orientation, and generates the amplicon product sequence with optimal annealing temperature ($T_a$).

### 5. Molecular Cloning Studio
- **Smooth Viewport & Card Scrolling**: Bounded, scrollable studio workspace with custom scrollbars supporting mouse wheel, trackpad, and keyboard navigation across all forms, sequence textareas, primer design results, and junction analysis tables.
- **Gibson Assembly (Isothermal Homology-based Cloning)**:
  - Joins DNA fragments sharing 15–40 bp overlapping terminal homology.
  - Simulates the combined action of $5' \rightarrow 3'$ exonuclease, DNA polymerase, and Taq DNA ligase at 50°C.
  - **Automated Gibson Primer Designer**: Automatically designs forward and reverse PCR primers with $5'$ vector homology arms (20–30 nt) and insert annealing cores, saving directly to the primer library.
  - Junction inspection table validating sequence overlaps and circular recombinant generation.
- **Anneal Oligos Cloning (CRISPR sgRNA & shRNA Guides)**:
  - Models the hybridization and ligation of synthesized complementary top and bottom single-stranded oligonucleotides into linearized vectors (e.g., BsmBI/BsaI digested Cas9 vectors).
  - Configurable $5'$ and $3'$ sticky overhang sequences (e.g., `CACC` / `AAAC` overhangs for pSpCas9(BB)-2A-Puro / PX459).
  - Live duplex visualization and one-click circular recombinant generation.
- **TA & TOPO Cloning**:
  - Simulates non-template-dependent terminal transferase 3'-A overhang addition from Taq polymerase amplicons into linearized T-vectors with single 3'-T overhangs (e.g., pGEM-T Easy, TOPO-TA).
  - Forward and reverse orientation selection with automatic overhang matching and recombinant assembly.
- **Restriction & Ligation**:
  - Insert ligation into vector backbones with overhang compatibility verification.
  - Retains and shifts existing feature annotations onto the recombinant plasmid.
- **Golden Gate Assembly (Type IIS)**:
  - Supports BsaI, SapI, and BsmBI scarless cohesive-end modular assembly.
- **1-Click Golden Gate Domestication**:
  - Automatically detects internal Type IIS sites (`BsaI`, `BsmBI`, `SapI`, `BbsI`) and introduces **silent (synonymous) codon mutations** inside coding sequences so 100% of the translated amino acid sequence is preserved.
- **Site-Directed Mutagenesis (SDM) Primer Designer**:
  - Designs both **Q5 back-to-back (non-overlapping)** and **QuikChange overlapping** mutagenic primer pairs for point substitutions, insertions, and deletions with thermodynamic $T_m$ optimization and 1-click mutant plasmid generation.

### 6. Epitope Tags, Cleavage Sites & Open Reading Frames (ORFs)
- **Epitope & Affinity Tags Library**:
  - Built-in library of standard molecular biology epitope tags and protease cleavage sites.
  - 14 commercial epitope tags: **6xHis, 8xHis, 10xHis, FLAG, HA, c-Myc, V5, Strep-Tag II, T7, VSV-G, S-Tag, AviTag, Glu-Glu, HSV**.
  - 6 commercial protease cleavage sites: **TEV, Thrombin, Enterokinase, Factor Xa, PreScission (HRV 3C), Genenase I**.
  - **One-Click Sequence Insertion**: Inserts optimized codon sequences at cursor.
  - **Auto-Scanner**: Scans active plasmid across forward and reverse strands, identifying all present peptide tags and automatically adding colored feature annotations.
- **Open Reading Frame (ORF) Analyzer**:
  - High-speed scan across all 6 reading frames (+1, +2, +3, -1, -2, -3) for Start-to-Stop open reading frames.
  - Configurable minimum size thresholds: $\ge 90\text{ bp}$ ($30\text{ aa}$), $\ge 150\text{ bp}$ ($50\text{ aa}$), $\ge 300\text{ bp}$ ($100\text{ aa}$), $\ge 600\text{ bp}$ ($200\text{ aa}$).
  - Displays Frame, Start, End, Length (bp & aa), estimated Molecular Weight ($M_w$ in kDa), and Stop Codon.
  - Interactive "Jump to Codons" and "Annotate as CDS" buttons.

### 7. Themes & Desktop Interface (SnapGene Look & Feel)
- **Day Theme (SnapGene Classic)**:
  - Signature SnapGene blue headers (`#0e639c`) and metallic silver/gray toolbars (`#f0f3f6`).
  - Notebook-style bottom view tabs with active white tab cards and blue highlights.
  - Authentic molecular biology nucleotide palette:
    - **A**: Green (`#15803d`)
    - **C**: Blue (`#1d4ed8`)
    - **G**: Black / Charcoal (`#111827`)
    - **T**: Red (`#dc2626`)
  - Crisp white circular plasmid map canvas with dark slate backbone ring and SnapGene's hallmark crimson/red (`#b91c1c`) unique restriction enzyme cut callouts.
- **Night Theme (Dark Bio-Fluorescence)**:
  - Deep dark slate canvas (`#0b0f17`), neon emerald/sky/amber/coral nucleotides, and gold restriction callouts.
- **Instant Theme Switching & Persistence**:
  - Dedicated **Day ☀️ / Night 🌙 Mode** button in the top navigation bar.
  - Preference saved automatically to `localStorage`.

### 8. Virtual Agarose Gel Electrophoresis
- Logarithmic migration model: Distance $\propto -\log_{10}(\text{size})$.
- Standard DNA ladders: **1 kb Plus DNA Ladder** and **100 bp DNA Ladder**.
- Multiple lanes: DNA Ladder, Uncut Plasmid, Single Digest, Double Digest, and PCR Amplicons.
- Agarose concentration selector ($0.8\%$, $1.0\%$, $1.5\%$, $2.0\%$).
- Transilluminator visual filters: UV (EtBr/GelRed orange glow), Blue Light (cyan), and Grayscale.

### 9. CRISPR gRNA Designer & Off-Target Screener
- Multi-nuclease PAM scanning across **SpCas9 (`NGG`)**, **SpCas9-NG (`NG`)**, **SaCas9 (`NNGRRT`)**, and **Cas12a / LbCpf1 (`TTTV`)** on both strands.
- Biophysical **On-Target Activity Scoring (0–100)** evaluating GC% balance, Pol III U6 terminator avoidance (`TTTT`), homopolymers, seed-region balance, and internal hairpin detection.
- **Intra-Plasmid Off-Target Screening**: Flags exact and 1–3 mismatch off-target hits elsewhere on the construct with specificity scoring.
- **1-Click Cloning Oligos & Annotation**: Generates ready-to-order top/bottom oligos (`CACC`/`AAAC` with automatic 5' U6 `G` rule, or Cas12a overhangs) and annotates guides directly onto the plasmid map.

### 10. Sanger Sequencing Verification & `.ab1` Chromatogram Viewer
- **Native Binary ABIF (`.ab1`) Parser**: Pure-JavaScript binary parser extracting 4-channel fluorescence traces, base calls (`PBAS`), Phred quality scores (`PCON`), and peak locations (`PLOC`), plus `.fastq` and plain sequence support.
- **High-DPI Canvas Chromatogram Viewer**: Interactive zoomable 4-channel trace plot (`A`, `C`, `G`, `T`) with Phred quality bars and Q20 threshold line.
- **Auto-Orienting Reference Alignment & Variant Calling**: Smith-Waterman local alignment automatically detects forward vs. reverse-complement orientation, reports `% Identity`, and pinpoints every **SNP**, **Insertion**, and **Deletion** with 1-click jump to the exact plasmid coordinate.
- Includes a **Load Demo `.ab1` Trace** generator to explore chromatogram verification immediately without needing external trace files.

### 11. Publication-Ready Map Export & In-App Scientific Self-Test
- **Vector SVG & 2× Retina PNG Map Export**: Export standalone print-ready circular plasmid maps directly from the map canvas controls (`📷 SVG` / `🖼️ PNG`) in either Day/Print or Night theme.
- **In-App Scientific Validation Self-Test**: Click **🛡️ Offline (Verified) → 🧪 Run Self-Test Now** to execute 10 deterministic bioinformatics invariants live in your browser with zero network I/O.

### 12. File Format Interoperability
- **GenBank (.gb, .gbk)**: Full import and export of LOCUS, FEATURES table, qualifiers, and ORIGIN sequence.
- **FASTA (.fasta, .fa)** & **FASTQ (.fastq, .fq)**: Multi-record import and 60-character wrapped export.
- **SnapGene (.dna)**: Direct binary parser for native SnapGene plasmid files.
- **ABIF Sanger Chromatograms (.ab1)**: Native binary trace and base-call parser.
- **Preloaded Library**: Includes pUC19, GFP, pCas9, and BlueScribe.

---

## 🚀 Installation & Getting Started

**Helix51 has zero external dependencies — no `npm install` is required!** You only need **Node.js v18 or higher** and any modern web browser (Chrome, Edge, Safari, or Firefox).

### Step 1: Install Node.js (if not already installed)
Check whether Node.js is installed by opening a terminal/command prompt and running:
```bash
node -v
```
If you see `v18.x.x` or higher, you're ready! Otherwise install Node.js:
- **Windows**: `winget install OpenJS.NodeJS.LTS` or download the LTS installer from [nodejs.org](https://nodejs.org)
- **macOS (MacBook)**: `brew install node` or download the `.pkg` installer from [nodejs.org](https://nodejs.org)
- **Linux (Ubuntu/Debian)**: `sudo apt update && sudo apt install -y nodejs` (or via [nvm](https://github.com/nvm-sh/nvm))

---

### Step 2: Download Helix51

#### Option A — Clone with Git (Recommended)
```bash
git clone https://github.com/kartech-me/Helix51.git
cd Helix51
```

#### Option B — Download ZIP (No Git Required)
1. Click the green **`<> Code`** button at the top of this GitHub page and choose **Download ZIP**.
2. Extract the ZIP archive anywhere on your computer (e.g., `Documents/Helix51`).

---

### Step 3: Launch Helix51

#### 🪟 On Windows
- **Fastest (Double-Click):** Double-click **`run-helix51.bat`** inside the `Helix51` folder.
- **PowerShell:**
  ```powershell
  .\run-helix51.ps1
  ```
- **Manual Command:**
  ```powershell
  npm start
  ```
  Then open **http://127.0.0.1:8080** in your browser.

#### 🍏 On macOS / MacBook
- **Fastest (Finder Double-Click):** Double-click **`run-helix51.command`** in Finder.
  - *First-time macOS Gatekeeper / permission note:* If macOS blocks the script on first run, open Terminal in the `Helix51` folder once and run:
    ```bash
    chmod +x run-helix51.command run-helix51.sh
    ```
    (Or right-click `run-helix51.command` → **Open**.)
- **Terminal Launcher:**
  ```bash
  ./run-helix51.sh
  ```
- **Direct Node.js Command:**
  ```bash
  npm start
  ```
  Then open **http://127.0.0.1:8080** in Safari, Chrome, or Firefox.

#### 🐧 On Linux
```bash
./run-helix51.sh
# or directly:
npm start
```
Then open **http://127.0.0.1:8080** in your browser.

---

### Changing the Port / Troubleshooting
- **Port 8080 already in use?** Start Helix51 on any other port using the `PORT` environment variable:
  - **macOS / Linux:** `PORT=3000 node server.js`
  - **Windows PowerShell:** `$env:PORT=3000; node server.js`
  - **Windows Command Prompt:** `set PORT=3000 && node server.js`
  Then open `http://127.0.0.1:3000`.
- **Stopping the server:** Press `Ctrl + C` in the terminal window.

---

### Running Automated Tests
Helix51 includes **37 automated unit tests** covering biophysical calculations, restriction cut geometry, CRISPR gRNA scoring, binary `.ab1` chromatogram parsing & alignment, SDM & Golden Gate domestication, file format parsers, primer design, cloning simulations, circular map layout, and the in-app scientific self-test suite:
```bash
npm test
```

---

## 🔬 Scientific Algorithms & Formulas

1. **Melting Temperature ($T_m$)**:
   $$\text{Salt Adjustment} = 16.6 \times \log_{10}([\text{Na}^+])$$
   $$T_m = 81.5 + \text{Salt Adjustment} + (0.41 \times \%GC) - \left(\frac{600}{N}\right)$$
   For oligos $< 14\text{ nt}$: Wallace Rule: $T_m = 2 \times (A + T) + 4 \times (G + C)$.
2. **PCR Annealing Temperature ($T_a$)**:
   $$T_a = \min(T_{m,\text{forward}}, T_{m,\text{reverse}}) - 5^\circ\text{C}$$
3. **Gel Migration**:
   $$y = y_{\text{top}} + \left(\frac{\log_{10}(\text{size}_{\text{max}}) - \log_{10}(\text{size})}{\log_{10}(\text{size}_{\text{max}}) - \log_{10}(\text{size}_{\text{min}})}\right)^{\text{concFactor}} \times (y_{\text{bottom}} - y_{\text{top}})$$

---

## ⚠️ Documented Limitations

1. **Complex Splicing in GenBank**: Nested `join(complement(1..10), 20..30)` compound features are flattened to their primary bounding span.
2. **Epigenetic Methylation Sensitivity**: dam/dcm methylation status is displayed for enzymes, but cleavage blocking is advisory and does not automatically mask genomic cut sites unless explicitly flagged.
3. **Whole-Genome CRISPR Off-Target Screening**: CRISPR off-target screening checks intra-plasmid off-targets locally (0–3 mismatches); whole-genome reference indexing (e.g., human GRCh38) is not bundled to keep Helix51 lightweight and zero-dependency.
4. **Offline Limitation**: Because Helix51 is completely offline and contacts no remote services, automatic NCBI BLAST search against the remote GenBank nucleotide database is not available; local motif search and Smith-Waterman alignment are used instead.

---

## 🤝 Contributing & Security
- Interested in contributing? Read [CONTRIBUTING.md](./CONTRIBUTING.md).
- For offline privacy architecture and security reporting, see [SECURITY.md](./SECURITY.md).

---

## 📜 License
**Helix51** is open-source software licensed under the **[MIT License](./LICENSE)**.

Copyright © 2026 Karthik Subramaniam Kalyankumar (`@kartech-me`). You are free to use, modify, and distribute this software under the terms of the MIT License.
