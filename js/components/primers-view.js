/**
 * Helix51 Primers & PCR Simulation Component
 * Primer management, automated thermodynamic primer designer,
 * cloning tail append, and virtual PCR amplicon simulation.
 */

import { state } from '../state/plasmid-state.js';
import { cleanDnaSequence } from '../bio/dna-utils.js';
import { analyzePrimer, designPrimers, simulatePcr } from '../bio/primer-engine.js';

export class PrimersView {
  constructor(containerElement, onSendToGelCallback) {
    this.container = containerElement;
    this.onSendToGel = onSendToGelCallback;
    this.activeSubtab = 'designer'; // 'designer', 'library', 'pcr'
    this.designResults = null;
    this.pcrResults = null;

    this.init();
  }

  init() {
    this.render();
    state.subscribe('plasmid:change', () => this.render());
  }

  render() {
    const plasmid = state.plasmid;
    const primers = plasmid.primers || [];
    const sel = state.selection;

    let html = `<div class="primers-panel">
      <div class="subtabs-bar">
        <button class="subtab-btn ${this.activeSubtab === 'designer' ? 'active' : ''}" data-subtab="designer">⚡ Automated Primer Designer</button>
        <button class="subtab-btn ${this.activeSubtab === 'pcr' ? 'active' : ''}" data-subtab="pcr">🧪 PCR Simulation</button>
        <button class="subtab-btn ${this.activeSubtab === 'library' ? 'active' : ''}" data-subtab="library">📚 Primer Library (${primers.length})</button>
      </div>

      <div class="subtab-content">`;

    if (this.activeSubtab === 'designer') {
      html += this.renderDesignerTab(sel, plasmid.sequence.length);
    } else if (this.activeSubtab === 'pcr') {
      html += this.renderPcrTab(primers);
    } else {
      html += this.renderLibraryTab(primers);
    }

    html += `</div></div>`;
    this.container.innerHTML = html;
    this.attachEvents();
  }

  renderDesignerTab(sel, maxLen) {
    const defaultStart = sel.start || 100;
    const defaultEnd = sel.end || Math.min(600, maxLen);

    let html = `<div class="designer-container">
      <div class="card designer-card">
        <h3>Design Optimal Primers for Target Region</h3>
        <p class="text-secondary">Thermodynamically balanced primer pairs with SantaLucia / salt-adjusted Tm calculations and 3' GC clamp verification.</p>

        <div class="form-grid">
          <div class="form-group">
            <label>Target Start Coordinate (bp):</label>
            <input type="number" id="target-start" min="1" max="${maxLen}" value="${defaultStart}" />
          </div>
          <div class="form-group">
            <label>Target End Coordinate (bp):</label>
            <input type="number" id="target-end" min="1" max="${maxLen}" value="${defaultEnd}" />
          </div>
          <div class="form-group">
            <label>Optimal Tm (°C):</label>
            <input type="number" id="opt-tm" value="60" min="45" max="72" />
          </div>
          <div class="form-group">
            <label>Primer Length Range (nt):</label>
            <div class="range-inputs">
              <input type="number" id="min-len" value="18" min="15" max="30" /> to
              <input type="number" id="max-len" value="25" min="18" max="35" />
            </div>
          </div>
        </div>

        <div class="form-row">
          <label>Add 5' Restriction Site Tail (Optional for Cloning):</label>
          <select id="tail-preset-select">
            <option value="">None (Standard Amplification)</option>
            <option value="GCGCGAATTC">EcoRI (GCGC-GAATTC)</option>
            <option value="GCGCGGATCC">BamHI (GCGC-GGATCC)</option>
            <option value="GCGCAAGCTT">HindIII (GCGC-AAGCTT)</option>
            <option value="GCGCCATATG">NdeI (GCGC-CATATG)</option>
            <option value="GCGCCTCGAG">XhoI (GCGC-CTCGAG)</option>
            <option value="GGTCTCA">BsaI (Golden Gate)</option>
          </select>
        </div>

        <div class="form-actions">
          <button id="run-design-btn" class="btn btn-primary">Find Optimal Primer Pairs</button>
        </div>
      </div>

      <div id="design-results-area">`;

    if (this.designResults) {
      html += this.renderDesignResultsTable();
    }

    html += `</div></div>`;
    return html;
  }

  renderDesignResultsTable() {
    const pairs = this.designResults.pairs || [];
    if (pairs.length === 0) {
      return `<div class="empty-state">No primer pairs satisfied all strict criteria in this window. Try widening the length or Tm tolerance.</div>`;
    }

    let out = `<div class="results-table-section">
      <h3>Recommended Primer Pairs (${pairs.length} found)</h3>
      <table class="data-table">
        <thead>
          <tr>
            <th>Rank</th>
            <th>Forward Primer (5'->3')</th>
            <th>Tm / GC</th>
            <th>Reverse Primer (5'->3')</th>
            <th>Tm / GC</th>
            <th>ΔTm</th>
            <th>Amplicon Size</th>
            <th>Ta (Anneal)</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>`;

    pairs.forEach((pair, idx) => {
      const f = pair.forward;
      const r = pair.reverse;

      out += `<tr>
        <td><strong>#${idx + 1}</strong></td>
        <td>
          <div class="font-mono text-sm">${f.analysis.sequence}</div>
          <small class="text-secondary">${f.start}..${f.end} (${f.analysis.length} nt)</small>
        </td>
        <td>${f.analysis.tm}°C / ${f.analysis.gc}%</td>
        <td>
          <div class="font-mono text-sm">${r.analysis.sequence}</div>
          <small class="text-secondary">${r.start}..${r.end} (${r.analysis.length} nt)</small>
        </td>
        <td>${r.analysis.tm}°C / ${r.analysis.gc}%</td>
        <td><span class="badge ${pair.tmDifference <= 2 ? 'badge-green' : 'badge-gold'}">${pair.tmDifference}°C</span></td>
        <td class="font-bold">${pair.ampliconSize.toLocaleString()} bp</td>
        <td><span class="badge badge-blue">${pair.recommendedAnnealingTemp}°C</span></td>
        <td>
          <button class="btn btn-small btn-primary add-pair-btn" data-index="${idx}">+ Save Pair</button>
        </td>
      </tr>`;
    });

    out += `</tbody></table></div>`;
    return out;
  }

  renderPcrTab(primers) {
    let html = `<div class="pcr-container">
      <div class="card">
        <h3>Simulate PCR Amplification</h3>
        <p class="text-secondary">Simulate virtual PCR from selected primers, evaluate annealing specificity, calculate amplicon size, and generate full amplicon sequence.</p>

        <div class="form-grid">
          <div class="form-group">
            <label>Forward Primer (5' -> 3'):</label>
            <input type="text" id="pcr-fwd-input" class="font-mono" placeholder="Paste or type primer sequence..." value="${primers[0] ? primers[0].sequence : ''}" />
          </div>
          <div class="form-group">
            <label>Reverse Primer (5' -> 3'):</label>
            <input type="text" id="pcr-rev-input" class="font-mono" placeholder="Paste or type primer sequence..." value="${primers[1] ? primers[1].sequence : ''}" />
          </div>
        </div>

        <div class="form-actions">
          <button id="run-pcr-btn" class="btn btn-primary">Run PCR Simulation</button>
        </div>
      </div>

      <div id="pcr-results-area">`;

    if (this.pcrResults) {
      if (this.pcrResults.success) {
        html += `<div class="card pcr-success-card">
          <h4>✓ Amplification Successful!</h4>
          <div class="pcr-stats-grid">
            <div class="stat-box">
              <span class="stat-label">Amplicon Length</span>
              <span class="stat-val">${this.pcrResults.ampliconLength.toLocaleString()} bp</span>
            </div>
            <div class="stat-box">
              <span class="stat-label">Recommended Ta</span>
              <span class="stat-val">${this.pcrResults.recommendedTa}°C</span>
            </div>
            <div class="stat-box">
              <span class="stat-label">Amplicon GC%</span>
              <span class="stat-val">${this.pcrResults.gcContent}%</span>
            </div>
            <div class="stat-box">
              <span class="stat-label">Priming Coordinates</span>
              <span class="stat-val">${this.pcrResults.forwardAnnealPos} .. ${this.pcrResults.reverseAnnealPos}</span>
            </div>
          </div>

          <div class="amplicon-seq-preview">
            <label>Amplicon Sequence (First 150 bp):</label>
            <textarea readonly class="font-mono">${this.pcrResults.ampliconSequence.substring(0, 150)}...</textarea>
          </div>

          <div class="form-actions">
            <button id="load-amplicon-btn" class="btn btn-secondary">Load Amplicon as Active Plasmid</button>
            <button id="pcr-to-gel-btn" class="btn btn-primary">Simulate on Agarose Gel →</button>
          </div>
        </div>`;
      } else {
        html += `<div class="card alert-error">
          <h4>✕ PCR Simulation Failed</h4>
          <p>${this.escapeHtml(this.pcrResults.error)}</p>
        </div>`;
      }
    }

    html += `</div></div>`;
    return html;
  }

  renderLibraryTab(primers) {
    let html = `<div class="library-container">
      <div class="panel-header-toolbar">
        <h3>Saved Primer Library</h3>
        <button id="add-manual-primer-btn" class="btn btn-primary">+ Add New Primer</button>
      </div>

      <table class="data-table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Sequence (5' -> 3')</th>
            <th>Length</th>
            <th>Tm (°C)</th>
            <th>GC%</th>
            <th>GC Clamp</th>
            <th>Warnings</th>
            <th width="80">Action</th>
          </tr>
        </thead>
        <tbody>`;

    if (primers.length === 0) {
      html += `<tr><td colspan="8" class="empty-cell">No primers saved yet. Use the designer or add manual primers.</td></tr>`;
    } else {
      primers.forEach(p => {
        const a = analyzePrimer(p.sequence);
        html += `<tr>
          <td class="font-bold">${this.escapeHtml(p.name)}</td>
          <td class="font-mono text-sm">${p.sequence}</td>
          <td>${a ? a.length : p.sequence.length} nt</td>
          <td>${a ? a.tm : '-'}°C</td>
          <td>${a ? a.gc : '-'}%</td>
          <td><span class="badge ${a && a.hasGcClamp ? 'badge-green' : 'badge-gold'}">${a && a.hasGcClamp ? 'Yes' : 'No'}</span></td>
          <td>${a && a.warnings.length ? `<span class="badge badge-gold" title="${a.warnings.join(', ')}">⚠️ ${a.warnings.length}</span>` : '✓ Optimal'}</td>
          <td>
            <button class="btn btn-small btn-delete-primer" data-id="${p.id}">✕</button>
          </td>
        </tr>`;
      });
    }

    html += `</tbody></table></div>`;
    return html;
  }

  attachEvents() {
    // Subtab navigation
    this.container.querySelectorAll('.subtab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.activeSubtab = btn.dataset.subtab;
        this.render();
      });
    });

    // Run Design button
    const designBtn = this.container.querySelector('#run-design-btn');
    if (designBtn) {
      designBtn.addEventListener('click', () => {
        const start = parseInt(this.container.querySelector('#target-start').value, 10);
        const end = parseInt(this.container.querySelector('#target-end').value, 10);
        const optTm = parseFloat(this.container.querySelector('#opt-tm').value);
        const minLen = parseInt(this.container.querySelector('#min-len').value, 10);
        const maxLen = parseInt(this.container.querySelector('#max-len').value, 10);
        const tail = this.container.querySelector('#tail-preset-select').value;

        const results = designPrimers(state.plasmid.sequence, start, end, {
          optTm, minLen, maxLen
        });

        // If tail was selected, prepend to primers
        if (tail && results.pairs) {
          results.pairs.forEach(p => {
            p.forward.analysis.sequence = tail + p.forward.analysis.sequence;
            p.forward.analysis = analyzePrimer(p.forward.analysis.sequence);
            p.reverse.analysis.sequence = tail + p.reverse.analysis.sequence;
            p.reverse.analysis = analyzePrimer(p.reverse.analysis.sequence);
          });
        }

        this.designResults = results;
        this.render();
      });
    }

    // Save primer pair button
    this.container.querySelectorAll('.add-pair-btn').forEach(b => {
      b.addEventListener('click', () => {
        const idx = parseInt(b.dataset.index, 10);
        const pair = this.designResults.pairs[idx];
        const namePrefix = state.plasmid.name.replace(/\s+/g, '_');

        state.addPrimer({
          name: `${namePrefix}_Fwd`,
          sequence: pair.forward.analysis.sequence
        });
        state.addPrimer({
          name: `${namePrefix}_Rev`,
          sequence: pair.reverse.analysis.sequence
        });

        alert('Forward and Reverse primers saved to primer library!');
        this.activeSubtab = 'library';
        this.render();
      });
    });

    // Run PCR button
    const pcrBtn = this.container.querySelector('#run-pcr-btn');
    if (pcrBtn) {
      pcrBtn.addEventListener('click', () => {
        const fwd = this.container.querySelector('#pcr-fwd-input').value;
        const rev = this.container.querySelector('#pcr-rev-input').value;
        const pcr = simulatePcr(state.plasmid.sequence, fwd, rev, state.plasmid.isCircular);
        this.pcrResults = pcr;
        this.render();
      });
    }

    // Load amplicon as active plasmid
    const loadAmpBtn = this.container.querySelector('#load-amplicon-btn');
    if (loadAmpBtn && this.pcrResults) {
      loadAmpBtn.addEventListener('click', () => {
        state.loadPlasmid({
          name: `${state.plasmid.name}_Amplicon`,
          isCircular: false,
          sequence: this.pcrResults.ampliconSequence,
          features: []
        }, true);
      });
    }

    // PCR to Gel button
    const pcrGelBtn = this.container.querySelector('#pcr-to-gel-btn');
    if (pcrGelBtn && this.onSendToGel && this.pcrResults) {
      pcrGelBtn.addEventListener('click', () => {
        this.onSendToGel(
          ['PCR Amplicon'],
          [{ size: this.pcrResults.ampliconLength, leftCutBy: 'Fwd Primer', rightCutBy: 'Rev Primer' }]
        );
      });
    }

    // Delete primer
    this.container.querySelectorAll('.btn-delete-primer').forEach(b => {
      b.addEventListener('click', () => {
        const id = b.dataset.id;
        state.deletePrimer(id);
      });
    });

    // Add manual primer
    const manualBtn = this.container.querySelector('#add-manual-primer-btn');
    if (manualBtn) {
      manualBtn.addEventListener('click', () => {
        const name = prompt('Enter primer name:', 'MyPrimer_1');
        if (!name) return;
        const seq = prompt('Enter primer sequence (5\' to 3\'):', 'ATGC');
        if (!seq) return;
        state.addPrimer({ name, sequence: cleanDnaSequence(seq) });
      });
    }
  }

  escapeHtml(str) {
    return (str || '').replace(/[&<>"']/g, m => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
  }
}
