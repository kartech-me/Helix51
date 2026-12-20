/**
 * Helix51 CRISPR gRNA Designer & Off-Target Screening Component
 * Interactive nuclease selector (SpCas9, SpCas9-NG, SaCas9, Cas12a), region/feature targeting,
 * activity & specificity scoring, cloning oligo synthesis, and 1-click plasmid annotation.
 */

import { state } from '../state/plasmid-state.js';
import {
  CRISPR_NUCLEASES,
  OLIGO_CLONING_PRESETS,
  findCrisprGuides,
  designGuideOligos
} from '../bio/crispr-engine.js';

export class CrisprView {
  constructor(containerElement, onNavigateToRange) {
    this.container = containerElement;
    this.onNavigateToRange = onNavigateToRange;
    this.nuclease = 'SpCas9';
    this.regionMode = 'full'; // 'full' | 'selection' | feature id
    this.oligoPreset = 'BbsI';
    this.minScore = 50;
    this.guides = [];
    this.selectedGuideIdx = null;
    this.statusMessage = '';

    this.init();
  }

  init() {
    this.render();
    state.subscribe('plasmid:change', () => {
      this.regionMode = 'full';
      this.guides = [];
      this.selectedGuideIdx = null;
      this.render();
    });
  }

  scan() {
    const plasmid = state.plasmid;
    if (!plasmid.sequence || plasmid.sequence.length < 25) {
      this.guides = [];
      this.statusMessage = 'Load a plasmid sequence (≥ 25 bp) to scan for CRISPR guides.';
      this.render();
      return;
    }

    let regionStart = 1;
    let regionEnd = plasmid.sequence.length;
    if (this.regionMode === 'selection' && state.selection.start && state.selection.end) {
      regionStart = state.selection.start;
      regionEnd = state.selection.end;
    } else if (this.regionMode !== 'full') {
      const feat = (plasmid.features || []).find(f => f.id === this.regionMode);
      if (feat) {
        regionStart = feat.start;
        regionEnd = feat.end;
      }
    }

    this.guides = findCrisprGuides(plasmid.sequence, {
      nuclease: this.nuclease,
      regionStart,
      regionEnd,
      isCircular: plasmid.isCircular,
      minScore: this.minScore,
      maxResults: 120
    });

    this.selectedGuideIdx = this.guides.length > 0 ? 0 : null;
    this.statusMessage = `Found ${this.guides.length} candidate ${this.nuclease} gRNAs (score ≥ ${this.minScore}).`;
    this.render();
  }

  render() {
    const plasmid = state.plasmid;
    const features = plasmid.features || [];
    const nucList = Object.values(CRISPR_NUCLEASES);
    const presetList = Object.entries(OLIGO_CLONING_PRESETS);
    const hasSelection = Boolean(state.selection.start && state.selection.end && state.selection.start !== state.selection.end);

    const activeGuide = (this.selectedGuideIdx !== null && this.guides[this.selectedGuideIdx])
      ? this.guides[this.selectedGuideIdx]
      : null;

    const oligoData = activeGuide ? designGuideOligos(activeGuide.spacer, this.oligoPreset) : null;

    let html = `<div class="crispr-panel">
      <div class="panel-header-toolbar crispr-toolbar">
        <div class="crispr-controls-row">
          <div class="control-inline">
            <label for="crispr-nuclease-select">Nuclease:</label>
            <select id="crispr-nuclease-select" class="small-select">
              ${nucList.map(n => `<option value="${n.id}" ${this.nuclease === n.id ? 'selected' : ''}>${n.id} (${n.pam} • ${n.spacerLen} nt)</option>`).join('')}
            </select>
          </div>

          <div class="control-inline">
            <label for="crispr-region-select">Target Region:</label>
            <select id="crispr-region-select" class="small-select">
              <option value="full" ${this.regionMode === 'full' ? 'selected' : ''}>Full Plasmid (1..${plasmid.sequence.length} bp)</option>
              ${hasSelection ? `<option value="selection" ${this.regionMode === 'selection' ? 'selected' : ''}>Active Selection (${state.selection.start}..${state.selection.end} bp)</option>` : ''}
              ${features.map(f => `<option value="${f.id}" ${this.regionMode === f.id ? 'selected' : ''}>Feature: ${this.escapeHtml(f.name)} (${f.start}..${f.end})</option>`).join('')}
            </select>
          </div>

          <div class="control-inline">
            <label for="crispr-min-score">Min Score:</label>
            <input type="number" id="crispr-min-score" class="small-input" min="0" max="100" value="${this.minScore}" style="width: 62px;" />
          </div>

          <button id="btn-scan-crispr" class="btn btn-primary btn-small">🎯 Find CRISPR gRNAs</button>
        </div>

        ${this.statusMessage ? `<div class="crispr-status-pill">${this.escapeHtml(this.statusMessage)}</div>` : ''}
      </div>

      <div class="crispr-workspace">
        <div class="crispr-table-wrap">`;

    if (this.guides.length === 0) {
      html += `<div class="empty-state" style="padding: 48px 20px;">
        <div style="font-size: 28px; margin-bottom: 8px;">🎯</div>
        <strong>CRISPR gRNA Designer &amp; Off-Target Screener</strong>
        <p class="text-secondary" style="margin-top: 6px; max-width: 480px;">
          Select a nuclease (SpCas9, SpCas9-NG, SaCas9, or Cas12a) and target region, then click
          <strong>Find CRISPR gRNAs</strong> to compute on-target activity scores, intra-plasmid off-target counts,
          and cloning oligos.
        </p>
      </div>`;
    } else {
      html += `<table class="data-table crispr-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Spacer Sequence (5' → 3')</th>
            <th>PAM</th>
            <th>Strand</th>
            <th>Cut (bp)</th>
            <th>GC%</th>
            <th>Activity</th>
            <th>Specificity</th>
            <th>Off-Targets</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${this.guides.map((g, idx) => {
            const actCls = g.onTargetScore >= 75 ? 'score-high' : (g.onTargetScore >= 55 ? 'score-med' : 'score-low');
            const specCls = g.specificityScore >= 85 ? 'score-high' : (g.specificityScore >= 60 ? 'score-med' : 'score-low');
            const isSel = idx === this.selectedGuideIdx;
            return `<tr class="crispr-row ${isSel ? 'selected-row' : ''}" data-idx="${idx}">
              <td>${idx + 1}</td>
              <td><code class="mono-seq">${g.spacer}</code></td>
              <td><span class="pam-badge">${g.pam}</span></td>
              <td>${g.strand === 1 ? 'Fwd (+)' : 'Rev (−)'}</td>
              <td>${g.cutPosition}</td>
              <td>${g.gc}%</td>
              <td><span class="score-pill ${actCls}">${g.onTargetScore}</span></td>
              <td><span class="score-pill ${specCls}">${g.specificityScore}</span></td>
              <td title="Exact: ${g.offTargets.exact}, 1-2 mm: ${g.offTargets.mm1to2}, 3 mm: ${g.offTargets.mm3}">
                ${g.offTargets.total === 0 ? '<span class="text-success">0 hits</span>' : `${g.offTargets.total} (${g.offTargets.exact} exact)`}
              </td>
              <td>
                <button class="btn btn-secondary btn-xs btn-crispr-jump" data-idx="${idx}" title="Jump to site in Sequence View">📍 View</button>
                <button class="btn btn-secondary btn-xs btn-crispr-annotate" data-idx="${idx}" title="Add gRNA as Feature Annotation">＋ Map</button>
              </td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>`;
    }

    html += `</div>`; // .crispr-table-wrap

    // Right / Bottom Oligo & Detail Card when a guide is selected
    if (activeGuide && oligoData) {
      html += `<div class="card crispr-detail-card">
        <div class="crispr-detail-header">
          <div>
            <h4>Selected gRNA #${this.selectedGuideIdx + 1} (${activeGuide.nuclease}) — Cut at bp ${activeGuide.cutPosition}</h4>
            <div class="text-secondary text-sm">
              Coordinates: ${activeGuide.start}..${activeGuide.end} (${activeGuide.strand === 1 ? 'Forward +' : 'Reverse −'}) •
              PAM: <code>${activeGuide.pam}</code> •
              Combined Score: <strong>${activeGuide.combinedScore}/100</strong>
            </div>
          </div>
          <div class="control-inline">
            <label for="crispr-oligo-preset">Vector Preset:</label>
            <select id="crispr-oligo-preset" class="small-select">
              ${presetList.map(([k, v]) => `<option value="${k}" ${this.oligoPreset === k ? 'selected' : ''}>${v.label}</option>`).join('')}
            </select>
          </div>
        </div>

        ${activeGuide.warnings.length > 0 ? `
          <div class="crispr-warnings">
            ⚠️ <strong>Biophysical Warnings:</strong> ${activeGuide.warnings.map(w => this.escapeHtml(w)).join(' • ')}
          </div>
        ` : `<div class="crispr-good-banner">✓ Clean biophysical profile — no Pol III terminators (TTTT), homopolymers, or hairpins detected.</div>`}

        <div class="oligo-box-grid">
          <div class="oligo-item">
            <div class="oligo-label">Top Oligo (5' → 3', ${oligoData.topLength} nt) ${oligoData.addedU6G ? '<span class="u6-badge">+5\' G for U6</span>' : ''}</div>
            <div class="oligo-seq-row">
              <code class="oligo-code">${oligoData.topOligo}</code>
              <button class="btn btn-secondary btn-xs btn-copy-oligo" data-seq="${oligoData.topOligo}">📋 Copy</button>
            </div>
          </div>
          <div class="oligo-item">
            <div class="oligo-label">Bottom Oligo (5' → 3', ${oligoData.bottomLength} nt)</div>
            <div class="oligo-seq-row">
              <code class="oligo-code">${oligoData.bottomOligo}</code>
              <button class="btn btn-secondary btn-xs btn-copy-oligo" data-seq="${oligoData.bottomOligo}">📋 Copy</button>
            </div>
          </div>
        </div>
      </div>`;
    }

    html += `</div></div>`;
    this.container.innerHTML = html;
    this.attachEvents();
  }

  attachEvents() {
    this.container.querySelector('#crispr-nuclease-select')?.addEventListener('change', (e) => {
      this.nuclease = e.target.value;
      const nuc = CRISPR_NUCLEASES[this.nuclease];
      if (nuc) this.oligoPreset = nuc.overhangPreset;
    });

    this.container.querySelector('#crispr-region-select')?.addEventListener('change', (e) => {
      this.regionMode = e.target.value;
    });

    this.container.querySelector('#crispr-min-score')?.addEventListener('change', (e) => {
      this.minScore = Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0));
    });

    this.container.querySelector('#btn-scan-crispr')?.addEventListener('click', () => {
      this.scan();
    });

    this.container.querySelector('#crispr-oligo-preset')?.addEventListener('change', (e) => {
      this.oligoPreset = e.target.value;
      this.render();
    });

    this.container.querySelectorAll('.crispr-row').forEach(row => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        this.selectedGuideIdx = parseInt(row.dataset.idx, 10);
        this.render();
      });
    });

    this.container.querySelectorAll('.btn-crispr-jump').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const g = this.guides[parseInt(btn.dataset.idx, 10)];
        if (!g) return;
        state.setSelection(g.start, g.end);
        if (this.onNavigateToRange) this.onNavigateToRange(g.start, g.end);
      });
    });

    this.container.querySelectorAll('.btn-crispr-annotate').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = parseInt(btn.dataset.idx, 10);
        const g = this.guides[idx];
        if (!g) return;
        state.addFeature({
          name: `gRNA_${g.nuclease}_${g.cutPosition}`,
          type: 'misc_feature',
          start: g.start,
          end: g.end,
          strand: g.strand,
          color: '#ec4899',
          notes: `${g.nuclease} gRNA (${g.spacer} | PAM: ${g.pam}) • Activity: ${g.onTargetScore}/100 • Cut: bp ${g.cutPosition}`
        });
        this.statusMessage = `Annotated gRNA_${g.nuclease}_${g.cutPosition} onto active plasmid!`;
        this.render();
      });
    });

    this.container.querySelectorAll('.btn-copy-oligo').forEach(btn => {
      btn.addEventListener('click', async () => {
        const seq = btn.dataset.seq;
        if (!seq) return;
        try {
          await navigator.clipboard.writeText(seq);
          const orig = btn.textContent;
          btn.textContent = '✓ Copied';
          setTimeout(() => { btn.textContent = orig; }, 1200);
        } catch {
          // Fallback if clipboard API restricted
        }
      });
    });
  }

  escapeHtml(str) {
    return (str || '').replace(/[&<>"']/g, m => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
  }
}
