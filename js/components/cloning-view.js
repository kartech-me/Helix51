/**
 * Helix51 Molecular Cloning Studio Component
 * Restriction-Ligation cloning, Gibson Homology Assembly, Golden Gate assembly,
 * overhang compatibility verification, and recombinant plasmid generation.
 */

import { state } from '../state/plasmid-state.js';
import { SAMPLE_PLASMIDS } from '../bio/sample-library.js';
import { RESTRICTION_ENZYMES } from '../bio/restriction-enzymes.js';
import {
  simulateRestrictionLigation,
  simulateGoldenGate,
  simulateGibsonAssembly,
  findHomologyOverlap,
  designGibsonPrimers,
  simulateAnnealOligos,
  simulateTACloning,
  designSiteDirectedMutagenesis,
  domesticateSequenceForGoldenGate
} from '../bio/cloning-engine.js';
import { cleanDnaSequence } from '../bio/dna-utils.js';

export class CloningView {
  constructor(containerElement) {
    this.container = containerElement;
    this.cloningMode = 'restriction'; // 'restriction', 'gibson', 'golden-gate'
    this.cloningResult = null;
    this.gibsonPrimerResult = null;

    this.init();
  }

  init() {
    this.render();
  }

  render() {
    let html = `<div class="cloning-panel">
      <div class="panel-header-toolbar">
        <div class="mode-selector">
          <label>Cloning Method:</label>
          <button class="pill-btn ${this.cloningMode === 'restriction' ? 'active' : ''}" data-mode="restriction">✂️ Restriction & Ligation</button>
          <button class="pill-btn ${this.cloningMode === 'gibson' ? 'active' : ''}" data-mode="gibson">🧬 Gibson Assembly (Isothermal)</button>
          <button class="pill-btn ${this.cloningMode === 'golden-gate' ? 'active' : ''}" data-mode="golden-gate">🧩 Golden Gate Assembly (Type IIS)</button>
          <button class="pill-btn ${this.cloningMode === 'anneal-oligos' ? 'active' : ''}" data-mode="anneal-oligos">🔗 Anneal Oligos (CRISPR / shRNA)</button>
          <button class="pill-btn ${this.cloningMode === 'ta-cloning' ? 'active' : ''}" data-mode="ta-cloning">🧪 TA &amp; TOPO Cloning</button>
          <button class="pill-btn ${this.cloningMode === 'sdm' ? 'active' : ''}" data-mode="sdm">✏️ Site-Directed Mutagenesis (SDM)</button>
          <button class="pill-btn ${this.cloningMode === 'domestication' ? 'active' : ''}" data-mode="domestication">🛡️ Golden Gate Domestication</button>
        </div>
      </div>

      <div class="cloning-workspace">`;

    if (this.cloningMode === 'restriction') {
      html += this.renderRestrictionCloning();
    } else if (this.cloningMode === 'gibson') {
      html += this.renderGibsonCloning();
    } else if (this.cloningMode === 'golden-gate') {
      html += this.renderGoldenGateCloning();
    } else if (this.cloningMode === 'anneal-oligos') {
      html += this.renderAnnealOligos();
    } else if (this.cloningMode === 'ta-cloning') {
      html += this.renderTACloning();
    } else if (this.cloningMode === 'sdm') {
      html += this.renderSDM();
    } else if (this.cloningMode === 'domestication') {
      html += this.renderDomestication();
    }

    html += `</div></div>`;
    this.container.innerHTML = html;
    this.attachEvents();
  }

  renderRestrictionCloning() {
    const plasmidKeys = Object.keys(SAMPLE_PLASMIDS);
    const enzymeOptions = RESTRICTION_ENZYMES.slice(0, 30).map(e => `<option value="${e.name}">${e.name} (${e.site})</option>`).join('');

    let html = `<div class="cloning-grid">
      <!-- Vector Selection Card -->
      <div class="card cloning-card">
        <h3>1. Vector (Backbone)</h3>
        <p class="text-secondary">Select the recipient cloning vector and cutting enzymes.</p>

        <div class="form-group">
          <label>Vector Plasmid:</label>
          <select id="vector-select">
            <option value="CURRENT">Current Workspace Plasmid (${state.plasmid.name})</option>
            ${plasmidKeys.map(k => `<option value="${k}">${SAMPLE_PLASMIDS[k].name} (${SAMPLE_PLASMIDS[k].length} bp)</option>`).join('')}
          </select>
        </div>

        <div class="form-row">
          <div class="form-group flex-1">
            <label>Enzyme 1 (5' End):</label>
            <select id="vector-e1-select">${enzymeOptions}</select>
          </div>
          <div class="form-group flex-1">
            <label>Enzyme 2 (3' End):</label>
            <select id="vector-e2-select">${enzymeOptions}</select>
          </div>
        </div>
      </div>

      <!-- Insert Selection Card -->
      <div class="card cloning-card">
        <h3>2. Insert Fragment</h3>
        <p class="text-secondary">Select the gene / DNA insert fragment and cutting enzymes.</p>

        <div class="form-group">
          <label>Insert Source:</label>
          <select id="insert-select">
            <option value="pGFP">GFP Fluorescent Gene (Insert)</option>
            <option value="CURRENT">Current Workspace Plasmid (${state.plasmid.name})</option>
            ${plasmidKeys.map(k => `<option value="${k}">${SAMPLE_PLASMIDS[k].name}</option>`).join('')}
          </select>
        </div>

        <div class="form-row">
          <div class="form-group flex-1">
            <label>Enzyme 1 (5' End):</label>
            <select id="insert-e1-select">${enzymeOptions}</select>
          </div>
          <div class="form-group flex-1">
            <label>Enzyme 2 (3' End):</label>
            <select id="insert-e2-select">${enzymeOptions}</select>
          </div>
        </div>
      </div>
    </div>

    <div class="cloning-action-bar">
      <button id="simulate-ligation-btn" class="btn btn-primary btn-large">⚡ Simulate Restriction Cloning & Ligation</button>
    </div>

    <div id="cloning-results-area">`;

    if (this.cloningResult) {
      html += this.renderCloningResult();
    }

    html += `</div>`;
    return html;
  }

  renderGibsonCloning() {
    const plasmidKeys = Object.keys(SAMPLE_PLASMIDS);

    let html = `<div class="card cloning-card">
      <h3>Gibson Assembly (Isothermal Homology-based Cloning)</h3>
      <p class="text-secondary">Gibson assembly joins overlapping DNA fragments using a 5'→3' exonuclease, a DNA polymerase, and a DNA ligase at 50°C. Adjacent fragments must share 15–40 bp homologous terminal sequences.</p>

      <div class="cloning-grid">
        <div class="card">
          <h4>1. Linearized Vector Backbone</h4>
          <div class="form-group">
            <label>Vector Template:</label>
            <select id="gibson-vector-select">
              <option value="CURRENT">Current Workspace Plasmid (${state.plasmid.name})</option>
              ${plasmidKeys.map(k => `<option value="${k}">${SAMPLE_PLASMIDS[k].name}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Vector Sequence (Linearized):</label>
            <textarea id="gibson-vector-seq" class="font-mono" rows="3">${state.plasmid.sequence.substring(0, 400)}</textarea>
          </div>
        </div>

        <div class="card">
          <h4>2. Insert Fragment</h4>
          <div class="form-group">
            <label>Insert Source:</label>
            <select id="gibson-insert-select">
              <option value="pGFP">GFP Reporter Gene (Sample)</option>
              <option value="CURRENT">Current Workspace Plasmid (${state.plasmid.name})</option>
              ${plasmidKeys.map(k => `<option value="${k}">${SAMPLE_PLASMIDS[k].name}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Insert Sequence:</label>
            <textarea id="gibson-insert-seq" class="font-mono" rows="3">${SAMPLE_PLASMIDS.pGFP ? SAMPLE_PLASMIDS.pGFP.sequence.substring(0, 300) : 'ATGGTGAGCAAGGGCGAGGAGCTGTTCACCGGGGTGGTGCCCATCCTGGTCGAGCTGGAC'}</textarea>
          </div>
        </div>
      </div>

      <div class="card form-grid" style="grid-template-columns: 1fr 1fr; margin-top: 10px;">
        <div class="form-group">
          <label>Required Homology Overlap Length (bp):</label>
          <input type="number" id="gibson-overlap-len" value="25" min="15" max="45" />
          <small class="text-secondary">Standard Gibson assembly uses 20–30 bp overlaps.</small>
        </div>
        <div class="form-actions" style="align-items: flex-end;">
          <button id="design-gibson-primers-btn" class="btn btn-secondary">📐 Auto-Design Gibson Overlap Primers</button>
        </div>
      </div>

      <div id="gibson-primers-area">`;

    if (this.gibsonPrimerResult && this.gibsonPrimerResult.success) {
      const p = this.gibsonPrimerResult;
      html += `<div class="card" style="border-color: var(--accent-primary); background: var(--bg-secondary);">
        <h4>✓ Designed Gibson PCR Primers with 5' Overhang Homology Tails</h4>
        <p class="text-secondary">Use these primers to PCR-amplify your insert. The 5' tails will create the required homologous overlap with your vector.</p>
        <div class="form-group" style="margin-bottom: 10px;">
          <label>Forward Primer (${p.forwardPrimer.totalLength} nt):</label>
          <div class="font-mono text-sm" style="background: var(--bg-card); padding: 8px; border-radius: 4px;">
            <span style="color: #38bdf8; font-weight: 700;">${p.forwardPrimer.homologyArm}</span><span style="color: #34d399;">${p.forwardPrimer.annealingCore}</span>
          </div>
          <small class="text-secondary"><span style="color: #38bdf8;">■ 5' Vector Homology Tail (${p.forwardPrimer.homologyArm.length} nt)</span> | <span style="color: #34d399;">■ Insert Annealing Core (${p.forwardPrimer.annealingCore.length} nt)</span></small>
        </div>
        <div class="form-group" style="margin-bottom: 12px;">
          <label>Reverse Primer (${p.reversePrimer.totalLength} nt):</label>
          <div class="font-mono text-sm" style="background: var(--bg-card); padding: 8px; border-radius: 4px;">
            <span style="color: #38bdf8; font-weight: 700;">${p.reversePrimer.homologyArm}</span><span style="color: #34d399;">${p.reversePrimer.annealingCore}</span>
          </div>
          <small class="text-secondary"><span style="color: #38bdf8;">■ 5' Vector Homology Tail (${p.reversePrimer.homologyArm.length} nt)</span> | <span style="color: #34d399;">■ Insert Annealing Core (${p.reversePrimer.annealingCore.length} nt)</span></small>
        </div>
        <button id="save-gibson-primers-btn" class="btn btn-small btn-primary">+ Save Primers to Library</button>
      </div>`;
    }

    html += `</div>

      <div class="cloning-action-bar">
        <button id="simulate-gibson-btn" class="btn btn-primary btn-large">⚡ Simulate Gibson Assembly</button>
      </div>
    </div>

    <div id="cloning-results-area">`;

    if (this.cloningResult) {
      html += this.renderCloningResult();
    }

    html += `</div>`;
    return html;
  }

  renderGoldenGateCloning() {
    let html = `<div class="card cloning-card">
      <h3>Golden Gate Modular Assembly</h3>
      <p class="text-secondary">Type IIS restriction endonucleases (BsaI, SapI, BsmBI) cleave outside their recognition sequences to generate customizable 4-bp sticky overhangs for scarless directional assembly.</p>

      <div class="form-group">
        <label>Type IIS Enzyme:</label>
        <select id="gg-enzyme-select">
          <option value="BsaI">BsaI (GGTCTC 1/5)</option>
          <option value="SapI">SapI (GCTCTTC 1/4)</option>
          <option value="BsmBI">BsmBI (CGTCTC 1/5)</option>
        </select>
      </div>

      <div class="form-group">
        <label>Vector Sequence (containing Type IIS cassette):</label>
        <textarea id="gg-vector-input" class="font-mono" rows="3">${state.plasmid.sequence.substring(0, 300)}</textarea>
      </div>

      <div class="form-group">
        <label>Insert Modules (one per line, flanked with Type IIS sites):</label>
        <textarea id="gg-inserts-input" class="font-mono" rows="3">GGTCTCAGGAGATGAATTCGTTCAACATTTGAGACC
GGTCTCACTTGATGACCATGATTACGCCAAGAGACC</textarea>
      </div>

      <div class="form-actions">
        <button id="simulate-goldengate-btn" class="btn btn-primary">Simulate Golden Gate Assembly</button>
      </div>
    </div>

    <div id="cloning-results-area">`;

    if (this.cloningResult) {
      html += this.renderCloningResult();
    }

    html += `</div>`;
    return html;
  }

  renderAnnealOligos() {
    const plasmidKeys = Object.keys(SAMPLE_PLASMIDS);

    let html = `<div class="card cloning-card">
      <h3>Anneal Oligos (CRISPR sgRNA / shRNA / Polylinkers)</h3>
      <p class="text-secondary">Simulates the annealing of two single-stranded oligonucleotides to form a double-stranded DNA fragment with custom 5' and 3' sticky overhangs, directly ligating into a digested vector backbone.</p>

      <div class="cloning-grid">
        <div class="card">
          <h4>1. Linearized Vector Backbone</h4>
          <div class="form-group">
            <label>Recipient Vector:</label>
            <select id="anneal-vector-select">
              <option value="CURRENT">Current Workspace Plasmid (${state.plasmid.name})</option>
              ${plasmidKeys.map(k => `<option value="${k}">${SAMPLE_PLASMIDS[k].name}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Vector Sequence (Linearized Backbone):</label>
            <textarea id="anneal-vector-seq" class="font-mono" rows="3">${state.plasmid.sequence.substring(0, 300)}</textarea>
          </div>
        </div>

        <div class="card">
          <h4>2. Complementary Oligos</h4>
          <div class="form-group">
            <label>Insert Name:</label>
            <input type="text" id="anneal-insert-name" value="CRISPR_sgRNA_Target" />
          </div>
          <div class="form-group">
            <label>Top Strand Oligo (5' → 3'):</label>
            <textarea id="anneal-top-seq" class="font-mono" rows="2" placeholder="e.g. CACCGTGTACGTCAGTAGCT">CACCGTGTACGTCAGTAGCT</textarea>
            <small class="text-secondary">Example contains 5' <code>CACC</code> overhang for BsmBI / BsaI</small>
          </div>
          <div class="form-group">
            <label>Bottom Strand Oligo (5' → 3'):</label>
            <textarea id="anneal-bot-seq" class="font-mono" rows="2" placeholder="e.g. AAACAGCTACTGACGTACAC">AAACAGCTACTGACGTACAC</textarea>
            <small class="text-secondary">Example contains 5' <code>AAAC</code> overhang (reverse complement of CACC)</small>
          </div>
        </div>
      </div>

      <div class="cloning-action-bar">
        <button id="simulate-anneal-btn" class="btn btn-primary btn-large">🔗 Anneal Oligos &amp; Insert into Vector</button>
      </div>
    </div>

    <div id="cloning-results-area">`;

    if (this.cloningResult) {
      html += this.renderCloningResult();
    }

    html += `</div>`;
    return html;
  }

  renderTACloning() {
    const plasmidKeys = Object.keys(SAMPLE_PLASMIDS);

    let html = `<div class="card cloning-card">
      <h3>TA &amp; TOPO Cloning (Taq-Amplified PCR Products)</h3>
      <p class="text-secondary">Taq DNA polymerase adds a non-templated adenosine (A) to 3' ends of PCR products. TA cloning vectors provide single 3' thymidine (T) overhangs for efficient, restriction-free cloning.</p>

      <div class="cloning-grid">
        <div class="card">
          <h4>1. Linearized TA Vector (with 3'-dT ends)</h4>
          <div class="form-group">
            <label>TA Vector Template:</label>
            <select id="ta-vector-select">
              <option value="pGEM-T">pGEM-T Easy Vector (3,000 bp)</option>
              <option value="CURRENT">Current Workspace Plasmid (${state.plasmid.name})</option>
              ${plasmidKeys.map(k => `<option value="${k}">${SAMPLE_PLASMIDS[k].name}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Vector Sequence (Linearized):</label>
            <textarea id="ta-vector-seq" class="font-mono" rows="3">${state.plasmid.sequence.substring(0, 300)}</textarea>
          </div>
        </div>

        <div class="card">
          <h4>2. PCR Amplicon Insert (with 3'-dA ends)</h4>
          <div class="form-group">
            <label>Insert Name:</label>
            <input type="text" id="ta-insert-name" value="Taq_PCR_Amplicon" />
          </div>
          <div class="form-group">
            <label>PCR Product Sequence:</label>
            <textarea id="ta-insert-seq" class="font-mono" rows="3">${SAMPLE_PLASMIDS.pGFP ? SAMPLE_PLASMIDS.pGFP.sequence.substring(0, 240) : 'ATGGTGAGCAAGGGCGAGGAGCTGTTCACCGGGGTGGTGCCCATCCTGGTCGAGCTGGAC'}</textarea>
          </div>
          <div class="form-group">
            <label>Ligation Orientation:</label>
            <select id="ta-orientation-select">
              <option value="forward">Forward (5' → 3')</option>
              <option value="reverse">Reverse Inverted (3' → 5')</option>
            </select>
          </div>
        </div>
      </div>

      <div class="cloning-action-bar">
        <button id="simulate-ta-btn" class="btn btn-primary btn-large">⚡ Simulate TA / TOPO Ligation</button>
      </div>
    </div>

    <div id="cloning-results-area">`;

    if (this.cloningResult) {
      html += this.renderCloningResult();
    }

    html += `</div>`;
    return html;
  }

  renderCloningResult() {
    const res = this.cloningResult;
    if (!res.success) {
      return `<div class="card alert-error">
        <h4>✕ Cloning Failed</h4>
        <p>${this.escapeHtml(res.error)}</p>
      </div>`;
    }

    return `<div class="card cloning-success-card">
      <h4>✓ Recombinant Plasmid Assembled Successfully!</h4>
      <div class="cloning-stats-grid">
        <div class="stat-box">
          <span class="stat-label">Product Name</span>
          <span class="stat-val font-mono">${res.recombinantName}</span>
        </div>
        <div class="stat-box">
          <span class="stat-label">Total Size</span>
          <span class="stat-val">${res.length.toLocaleString()} bp</span>
        </div>
        <div class="stat-box">
          <span class="stat-label">Backbone Size</span>
          <span class="stat-val">${(res.vectorBackboneSize || res.length).toLocaleString()} bp</span>
        </div>
        <div class="stat-box">
          <span class="stat-label">Insert Size</span>
          <span class="stat-val">${(res.insertSize || 0).toLocaleString()} bp</span>
        </div>
      </div>

      ${res.junctions && Array.isArray(res.junctions) ? `
        <div class="junction-details">
          <h5 style="margin-bottom: 6px;">Homology Junction Analysis:</h5>
          <table class="data-table" style="margin-top: 4px;">
            <thead>
              <tr>
                <th>Junction</th>
                <th>Overlap Length</th>
                <th>Homology Sequence</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              ${res.junctions.map(j => `
                <tr>
                  <td><strong>${j.fromFragment} → ${j.toFragment}</strong></td>
                  <td>${j.overlapLength} bp</td>
                  <td class="font-mono text-sm">${j.overlapSequence || '-'}</td>
                  <td><span class="badge ${j.hasSufficientOverlap ? 'badge-green' : 'badge-gold'}">${j.hasSufficientOverlap ? '✓ Compatible' : '⚠️ Low Overlap'}</span></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : (res.junctions ? `
        <div class="junction-details">
          <p><strong>Left Junction:</strong> ${res.junctions.leftJunction}</p>
          <p><strong>Right Junction:</strong> ${res.junctions.rightJunction}</p>
          <p><strong>Orientation:</strong> <span class="badge badge-green">${res.orientation}</span></p>
        </div>
      ` : '')}

      <div class="form-actions">
        <button id="load-clone-into-workspace-btn" class="btn btn-primary">Load Recombinant Plasmid into Workspace →</button>
      </div>
    </div>`;
  }

  attachEvents() {
    // Mode toggle
    this.container.querySelectorAll('.mode-selector .pill-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.cloningMode = btn.dataset.mode;
        this.cloningResult = null;
        this.render();
      });
    });

    // Default enzyme dropdown settings (EcoRI + BamHI)
    const vE1 = this.container.querySelector('#vector-e1-select');
    const vE2 = this.container.querySelector('#vector-e2-select');
    const iE1 = this.container.querySelector('#insert-e1-select');
    const iE2 = this.container.querySelector('#insert-e2-select');
    if (vE1) vE1.value = 'EcoRI';
    if (vE2) vE2.value = 'BamHI';
    if (iE1) iE1.value = 'EcoRI';
    if (iE2) iE2.value = 'BamHI';

    // Simulate Ligation button
    const ligBtn = this.container.querySelector('#simulate-ligation-btn');
    if (ligBtn) {
      ligBtn.addEventListener('click', () => {
        const vKey = this.container.querySelector('#vector-select').value;
        const iKey = this.container.querySelector('#insert-select').value;

        const vector = vKey === 'CURRENT' ? state.plasmid : (SAMPLE_PLASMIDS[vKey] || state.plasmid);
        const insert = iKey === 'CURRENT' ? state.plasmid : (SAMPLE_PLASMIDS[iKey] || SAMPLE_PLASMIDS.pGFP);

        const v1 = vE1.value;
        const v2 = vE2.value;
        const i1 = iE1.value;
        const i2 = iE2.value;

        const result = simulateRestrictionLigation(vector, v1, v2, insert, i1, i2);
        this.cloningResult = result;
        this.render();
      });
    }

    // Gibson Assembly Vector & Insert Select Listeners
    const gibsonVectorSel = this.container.querySelector('#gibson-vector-select');
    const gibsonInsertSel = this.container.querySelector('#gibson-insert-select');
    const gibsonVectorSeq = this.container.querySelector('#gibson-vector-seq');
    const gibsonInsertSeq = this.container.querySelector('#gibson-insert-seq');

    if (gibsonVectorSel && gibsonVectorSeq) {
      gibsonVectorSel.addEventListener('change', (e) => {
        const val = e.target.value;
        const plasmid = val === 'CURRENT' ? state.plasmid : (SAMPLE_PLASMIDS[val] || state.plasmid);
        gibsonVectorSeq.value = plasmid.sequence || '';
      });
    }

    if (gibsonInsertSel && gibsonInsertSeq) {
      gibsonInsertSel.addEventListener('change', (e) => {
        const val = e.target.value;
        const plasmid = val === 'CURRENT' ? state.plasmid : (SAMPLE_PLASMIDS[val] || SAMPLE_PLASMIDS.pGFP);
        gibsonInsertSeq.value = plasmid.sequence || '';
      });
    }

    // Auto-Design Gibson Primers button
    const designGibsonBtn = this.container.querySelector('#design-gibson-primers-btn');
    if (designGibsonBtn) {
      designGibsonBtn.addEventListener('click', () => {
        const vSeq = this.container.querySelector('#gibson-vector-seq').value;
        const iSeq = this.container.querySelector('#gibson-insert-seq').value;
        const overlapLen = parseInt(this.container.querySelector('#gibson-overlap-len').value, 10) || 25;

        const result = designGibsonPrimers(vSeq, iSeq, { homologyLen: overlapLen });
        this.gibsonPrimerResult = result;
        this.render();
      });
    }

    // Save Gibson Primers button
    const saveGibsonPrimersBtn = this.container.querySelector('#save-gibson-primers-btn');
    if (saveGibsonPrimersBtn && this.gibsonPrimerResult && this.gibsonPrimerResult.success) {
      saveGibsonPrimersBtn.addEventListener('click', () => {
        const p = this.gibsonPrimerResult;
        state.addPrimer({ name: p.forwardPrimer.name, sequence: p.forwardPrimer.sequence });
        state.addPrimer({ name: p.reversePrimer.name, sequence: p.reversePrimer.sequence });
        alert('Gibson assembly primers saved to primer library!');
      });
    }

    // Simulate Gibson button
    const gibsonBtn = this.container.querySelector('#simulate-gibson-btn');
    if (gibsonBtn) {
      gibsonBtn.addEventListener('click', () => {
        const vSeq = this.container.querySelector('#gibson-vector-seq').value;
        const iSeq = this.container.querySelector('#gibson-insert-seq').value;
        const overlapLen = parseInt(this.container.querySelector('#gibson-overlap-len').value, 10) || 25;

        const vectorObj = {
          name: state.plasmid.name || 'Vector',
          sequence: vSeq,
          features: state.plasmid.features || []
        };
        const insertObj = {
          name: 'Insert_Fragment',
          sequence: iSeq,
          features: []
        };

        const result = simulateGibsonAssembly(vectorObj, [insertObj], { minOverlap: overlapLen });
        this.cloningResult = result;
        this.render();
      });
    }

    // Simulate Golden Gate button
    const ggBtn = this.container.querySelector('#simulate-goldengate-btn');
    if (ggBtn) {
      ggBtn.addEventListener('click', () => {
        const enzyme = this.container.querySelector('#gg-enzyme-select').value;
        const vectorSeq = this.container.querySelector('#gg-vector-input').value;
        const inserts = this.container.querySelector('#gg-inserts-input').value.split('\n');

        const result = simulateGoldenGate(vectorSeq, inserts, enzyme);
        this.cloningResult = result;
        this.render();
      });
    }

    // Anneal Oligos Vector selector & button
    const annealVectorSel = this.container.querySelector('#anneal-vector-select');
    const annealVectorSeq = this.container.querySelector('#anneal-vector-seq');
    if (annealVectorSel && annealVectorSeq) {
      annealVectorSel.addEventListener('change', (e) => {
        const val = e.target.value;
        const plasmid = val === 'CURRENT' ? state.plasmid : (SAMPLE_PLASMIDS[val] || state.plasmid);
        annealVectorSeq.value = plasmid.sequence || '';
      });
    }

    const annealBtn = this.container.querySelector('#simulate-anneal-btn');
    if (annealBtn) {
      annealBtn.addEventListener('click', () => {
        const vSeq = this.container.querySelector('#anneal-vector-seq').value;
        const topOligo = this.container.querySelector('#anneal-top-seq').value;
        const botOligo = this.container.querySelector('#anneal-bot-seq').value;
        const insertName = this.container.querySelector('#anneal-insert-name').value || 'Annealed_Oligos';

        const vectorObj = {
          name: state.plasmid.name || 'Vector',
          sequence: vSeq,
          features: state.plasmid.features || []
        };

        const result = simulateAnnealOligos(vectorObj, topOligo, botOligo, { insertName });
        this.cloningResult = result;
        this.render();
      });
    }

    // TA Cloning Vector selector & button
    const taVectorSel = this.container.querySelector('#ta-vector-select');
    const taVectorSeq = this.container.querySelector('#ta-vector-seq');
    if (taVectorSel && taVectorSeq) {
      taVectorSel.addEventListener('change', (e) => {
        const val = e.target.value;
        const plasmid = val === 'CURRENT' ? state.plasmid : (SAMPLE_PLASMIDS[val] || state.plasmid);
        taVectorSeq.value = plasmid.sequence || '';
      });
    }

    const taBtn = this.container.querySelector('#simulate-ta-btn');
    if (taBtn) {
      taBtn.addEventListener('click', () => {
        const vSeq = this.container.querySelector('#ta-vector-seq').value;
        const insertSeq = this.container.querySelector('#ta-insert-seq').value;
        const orientation = this.container.querySelector('#ta-orientation-select').value;
        const insertName = this.container.querySelector('#ta-insert-name').value || 'TA_Insert';

        const vectorObj = {
          name: state.plasmid.name || 'TAVector',
          sequence: vSeq,
          features: state.plasmid.features || []
        };

        const result = simulateTACloning(vectorObj, insertSeq, { orientation, insertName });
        this.cloningResult = result;
        this.render();
      });
    }

    // Load clone into workspace
    const loadBtn = this.container.querySelector('#load-clone-into-workspace-btn');
    if (loadBtn && this.cloningResult && this.cloningResult.success) {
      loadBtn.addEventListener('click', () => {
        state.loadPlasmid({
          name: this.cloningResult.recombinantName,
          isCircular: this.cloningResult.isCircular ?? true,
          sequence: this.cloningResult.sequence,
          features: this.cloningResult.features || []
        }, true);
        if (window.app && window.app.showToast) {
          window.app.showToast(`Loaded "${this.cloningResult.recombinantName}" (${this.cloningResult.length.toLocaleString()} bp) into workspace!`, 'success');
        }
      });
    }

    // SDM Design & Simulate
    const sdmBtn = this.container.querySelector('#simulate-sdm-btn');
    if (sdmBtn) {
      sdmBtn.addEventListener('click', () => {
        const mode = this.container.querySelector('#sdm-mode-select').value;
        const method = this.container.querySelector('#sdm-method-select').value;
        const position = parseInt(this.container.querySelector('#sdm-pos-input').value, 10) || 1;
        const newBases = this.container.querySelector('#sdm-bases-input')?.value || '';
        const deleteLength = parseInt(this.container.querySelector('#sdm-del-len-input')?.value, 10) || 3;

        this.sdmResult = designSiteDirectedMutagenesis(state.plasmid, {
          mode,
          method,
          position,
          newBases,
          deleteLength
        });
        this.cloningResult = this.sdmResult.success ? this.sdmResult : null;
        this.render();
      });
    }

    // Golden Gate Domestication
    const domBtn = this.container.querySelector('#run-domestication-btn');
    if (domBtn) {
      domBtn.addEventListener('click', () => {
        const enzyme = this.container.querySelector('#dom-enzyme-select').value;
        const cdsId = this.container.querySelector('#dom-cds-select').value;
        const plasmid = state.plasmid;
        const feat = cdsId ? (plasmid.features || []).find(f => f.id === cdsId) : null;

        this.domResult = domesticateSequenceForGoldenGate(plasmid.sequence, enzyme, {
          isCircular: plasmid.isCircular,
          cdsStart: feat ? feat.start : null,
          cdsEnd: feat ? feat.end : null,
          cdsStrand: feat ? feat.strand : 1
        });
        this.render();
      });
    }

    const applyDomBtn = this.container.querySelector('#apply-domestication-btn');
    if (applyDomBtn && this.domResult && this.domResult.success && !this.domResult.alreadyDomesticated) {
      applyDomBtn.addEventListener('click', () => {
        const plasmid = state.plasmid;
        state.loadPlasmid({
          name: `${plasmid.name}_${this.domResult.enzyme}_Domesticated`,
          isCircular: plasmid.isCircular,
          sequence: this.domResult.sequence,
          features: (plasmid.features || []).map(f => ({ ...f }))
        }, true);
        if (window.app && window.app.showToast) {
          window.app.showToast(`Domesticated plasmid loaded (${this.domResult.sitesRemoved} internal ${this.domResult.enzyme} site(s) removed)!`, 'success');
        }
      });
    }
  }

  renderSDM() {
    const plasmid = state.plasmid;
    const defaultPos = state.selection.start || Math.min(100, plasmid.sequence.length);
    const res = this.sdmResult;

    let html = `<div class="card cloning-card">
      <h3>✏️ Site-Directed Mutagenesis (SDM) Primer Designer</h3>
      <p class="text-secondary">Design Q5 back-to-back (non-overlapping) or QuikChange overlapping mutagenic primers for point substitutions, insertions, or deletions on <strong>${this.escapeHtml(plasmid.name)}</strong> (${plasmid.sequence.length} bp).</p>

      <div class="form-row">
        <div class="form-group flex-1">
          <label>Mutation Type:</label>
          <select id="sdm-mode-select">
            <option value="substitution">Substitution (Point / Codon Change)</option>
            <option value="insertion">Insertion (Add Bases / Tag)</option>
            <option value="deletion">Deletion (Remove Bases)</option>
          </select>
        </div>
        <div class="form-group flex-1">
          <label>Primer Strategy:</label>
          <select id="sdm-method-select">
            <option value="q5">Q5 Back-to-Back (Non-Overlapping, Exponential PCR)</option>
            <option value="quikchange">QuikChange (Overlapping Complementary Pair)</option>
          </select>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group flex-1">
          <label>Target Start Position (1-based bp):</label>
          <input type="number" id="sdm-pos-input" min="1" max="${plasmid.sequence.length}" value="${defaultPos}" />
        </div>
        <div class="form-group flex-1">
          <label>New / Inserted Bases (5' → 3', e.g. CAT):</label>
          <input type="text" id="sdm-bases-input" placeholder="e.g. CAT or G" value="CAT" />
        </div>
        <div class="form-group flex-1">
          <label>Deletion Length (bp, if Deletion):</label>
          <input type="number" id="sdm-del-len-input" min="1" max="500" value="3" />
        </div>
      </div>

      <div class="form-actions">
        <button id="simulate-sdm-btn" class="btn btn-primary">✏️ Design Mutagenic Primers &amp; Simulate</button>
      </div>
    </div>`;

    if (res) {
      if (!res.success) {
        html += `<div class="alert-banner alert-error" style="margin-top:12px;">⚠️ ${this.escapeHtml(res.error)}</div>`;
      } else {
        html += `<div class="card cloning-card" style="margin-top: 14px;">
          <h4>✓ Mutagenic Primers &amp; Mutant Construct Ready</h4>
          <p class="text-secondary text-sm">
            Edit at bp <strong>${res.position}</strong>: <code>${res.originalBases || '∅'}</code> → <code>${res.newBases || '∅'}</code>
            (Δ ${res.deltaLength >= 0 ? '+' : ''}${res.deltaLength} bp • New length: <strong>${res.length.toLocaleString()} bp</strong> • Recommended Ta: <strong>${res.primers.recommendedTa} °C</strong>)
          </p>
          <table class="data-table" style="margin: 10px 0;">
            <thead>
              <tr><th>Primer</th><th>Sequence (5' → 3')</th><th>Length</th><th>Anneal Tm</th><th>GC%</th></tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Forward SDM</strong></td>
                <td><code class="mono-seq">${res.primers.forward.sequence}</code></td>
                <td>${res.primers.forward.length} nt</td>
                <td>${res.primers.forward.annealTm} °C</td>
                <td>${res.primers.forward.gc}%</td>
              </tr>
              <tr>
                <td><strong>Reverse SDM</strong></td>
                <td><code class="mono-seq">${res.primers.reverse.sequence}</code></td>
                <td>${res.primers.reverse.length} nt</td>
                <td>${res.primers.reverse.annealTm} °C</td>
                <td>${res.primers.reverse.gc}%</td>
              </tr>
            </tbody>
          </table>
          <div class="form-actions">
            <button id="load-clone-into-workspace-btn" class="btn btn-primary">Load Mutant Plasmid into Workspace →</button>
          </div>
        </div>`;
      }
    }

    return html;
  }

  renderDomestication() {
    const plasmid = state.plasmid;
    const cdsFeatures = (plasmid.features || []).filter(f => ['CDS', 'gene', 'insert'].includes(f.type));
    const res = this.domResult;

    let html = `<div class="card cloning-card">
      <h3>🛡️ 1-Click Golden Gate Domestication</h3>
      <p class="text-secondary">
        Automatically detect and remove internal Type IIS recognition sites from <strong>${this.escapeHtml(plasmid.name)}</strong>.
        When a coding sequence (CDS) is selected, Helix51 introduces <strong>synonymous (silent) codon mutations</strong> that eliminate internal cut sites while preserving 100% of the amino acid sequence.
      </p>

      <div class="form-row">
        <div class="form-group flex-1">
          <label>Type IIS Enzyme to Clear:</label>
          <select id="dom-enzyme-select">
            <option value="BsaI">BsaI (GGTCTC)</option>
            <option value="BsmBI">BsmBI (CGTCTC)</option>
            <option value="SapI">SapI (GCTCTTC)</option>
            <option value="BbsI">BbsI (GAAGAC)</option>
          </select>
        </div>
        <div class="form-group flex-1">
          <label>Preserve Reading Frame of CDS (Optional):</label>
          <select id="dom-cds-select">
            <option value="">None (Any minimal 1-bp disruption)</option>
            ${cdsFeatures.map(f => `<option value="${f.id}">${this.escapeHtml(f.name)} (${f.start}..${f.end}, ${f.strand === -1 ? 'Rev −' : 'Fwd +'})</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="form-actions">
        <button id="run-domestication-btn" class="btn btn-primary">🛡️ Scan &amp; Domesticate Internal Sites</button>
      </div>
    </div>`;

    if (res) {
      if (res.alreadyDomesticated) {
        html += `<div class="card cloning-card" style="margin-top: 14px;">
          <div class="crispr-good-banner">✓ <strong>Already Domesticated!</strong> Zero internal ${res.enzyme} (${res.recognitionSite}) sites exist in ${this.escapeHtml(plasmid.name)}.</div>
        </div>`;
      } else {
        html += `<div class="card cloning-card" style="margin-top: 14px;">
          <h4>${res.success ? '✓' : '⚠️'} Domestication Plan: ${res.sitesRemoved} ${res.enzyme} Site(s) Removed (${res.remainingSites} Remaining)</h4>
          <table class="data-table" style="margin: 10px 0;">
            <thead>
              <tr><th>Position (bp)</th><th>Motif</th><th>Base Change</th><th>Codon / Protein Effect</th><th>Type</th></tr>
            </thead>
            <tbody>
              ${res.edits.map(e => `<tr>
                <td><strong>${e.position}</strong></td>
                <td><code>${e.originalMotif}</code> (${e.strand === 1 ? '+' : '−'})</td>
                <td><code>${e.oldBase} → ${e.newBase}</code></td>
                <td>${e.isSilent ? `<code>${e.oldCodon} → ${e.newCodon}</code> (<strong>${e.aminoAcid}</strong> preserved)` : 'Non-coding disruption'}</td>
                <td><span class="badge ${e.isSilent ? 'badge-green' : 'badge-gold'}">${e.isSilent ? '✓ Silent (Synonymous)' : 'Point Edit'}</span></td>
              </tr>`).join('')}
            </tbody>
          </table>
          <div class="form-actions">
            <button id="apply-domestication-btn" class="btn btn-primary">Apply All Edits &amp; Load Domesticated Plasmid →</button>
          </div>
        </div>`;
      }
    }

    return html;
  }

  escapeHtml(str) {
    return (str || '').replace(/[&<>"']/g, m => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
  }
}
