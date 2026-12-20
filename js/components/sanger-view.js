/**
 * Helix51 Sanger Sequencing & ABIF (.ab1) Chromatogram Verification Component
 * Parses binary .ab1 chromatograms, FASTQ, and plain Sanger reads; renders high-DPI
 * 4-channel fluorescence traces with Phred quality bars; and aligns reads against the active plasmid.
 */

import { state } from '../state/plasmid-state.js';
import { cleanDnaSequence } from '../bio/dna-utils.js';
import {
  parseAb1Buffer,
  parseFastq,
  generateDemoSangerRead,
  alignReadToReference
} from '../bio/sanger-engine.js';

export class SangerView {
  constructor(containerElement, onNavigateToPos) {
    this.container = containerElement;
    this.onNavigateToPos = onNavigateToPos;
    this.readData = null;
    this.alignment = null;
    this.traceZoom = 1.4; // horizontal scale factor
    this.errorMsg = '';

    this.init();
  }

  init() {
    this.render();
    state.subscribe('plasmid:change', () => {
      if (this.readData) {
        this.runAlignment();
      } else {
        this.render();
      }
    });
  }

  loadRead(readObj) {
    this.readData = readObj;
    this.errorMsg = '';
    this.runAlignment();
  }

  runAlignment() {
    if (!this.readData || !this.readData.sequence) {
      this.alignment = null;
      this.render();
      return;
    }
    const plasmid = state.plasmid;
    this.alignment = alignReadToReference(this.readData.sequence, plasmid.sequence, {
      isCircular: plasmid.isCircular,
      qualities: this.readData.qualities || []
    });
    this.render();
  }

  async handleFileUpload(file) {
    if (!file) return;
    this.errorMsg = '';
    const lower = file.name.toLowerCase();

    try {
      if (lower.endsWith('.ab1') || lower.endsWith('.abi')) {
        const buf = await file.arrayBuffer();
        const parsed = parseAb1Buffer(buf);
        if (!parsed.sampleName || parsed.sampleName === 'Sanger_Read') {
          parsed.sampleName = file.name.replace(/\.(ab1|abi)$/i, '');
        }
        this.loadRead(parsed);
      } else if (lower.endsWith('.fastq') || lower.endsWith('.fq')) {
        const text = await file.text();
        const recs = parseFastq(text);
        if (!recs.length) throw new Error('No valid FASTQ reads found in file.');
        this.loadRead(recs[0]);
      } else {
        const text = await file.text();
        // Strip FASTA headers if present
        const seq = cleanDnaSequence(text.split(/\r?\n/).filter(l => !l.startsWith('>')).join(''));
        if (seq.length < 10) throw new Error('Sequence file must contain at least 10 DNA bases.');
        this.loadRead({
          format: 'FASTA / Text',
          sampleName: file.name,
          sequence: seq,
          qualities: new Array(seq.length).fill(35),
          meanQuality: 35,
          peakLocations: [],
          traces: null
        });
      }
    } catch (err) {
      this.errorMsg = err.message || 'Failed to parse sequencing file.';
      this.render();
    }
  }

  render() {
    const read = this.readData;
    const aln = this.alignment;
    const hasTraces = Boolean(read && read.traces && read.traces.A && read.traces.A.length > 0);

    let html = `<div class="sanger-panel">
      <div class="panel-header-toolbar sanger-toolbar">
        <div class="crispr-controls-row">
          <button id="btn-sanger-upload" class="btn btn-primary btn-small">📂 Load .ab1 / .fastq / .seq</button>
          <input type="file" id="sanger-file-input" style="display:none;" accept=".ab1,.abi,.fastq,.fq,.fasta,.fa,.seq,.txt" />
          <button id="btn-sanger-demo" class="btn btn-secondary btn-small" title="Generate a realistic 4-channel Sanger chromatogram with 1 SNP from the active plasmid">
            ✨ Load Demo .ab1 Trace (with 1 SNP)
          </button>
          <button id="btn-sanger-paste-toggle" class="btn btn-secondary btn-small">📋 Paste Sanger Read</button>
          ${hasTraces ? `
            <div class="control-inline" style="margin-left: auto;">
              <label for="sanger-zoom-range">Trace Zoom:</label>
              <input type="range" id="sanger-zoom-range" min="0.6" max="3.0" step="0.2" value="${this.traceZoom}" style="width: 90px;" />
            </div>
          ` : ''}
        </div>
      </div>

      <div id="sanger-paste-box" class="card sanger-paste-drawer" style="display: none;">
        <div class="form-group">
          <label>Paste Sanger Read Sequence (5' → 3' or Reverse Read — auto-oriented against ${this.escapeHtml(state.plasmid.name)}):</label>
          <textarea id="sanger-paste-textarea" rows="3" placeholder="Paste raw DNA sequence or FASTA read..."></textarea>
        </div>
        <button id="btn-align-pasted-read" class="btn btn-primary btn-small">Align Against Active Plasmid</button>
      </div>

      ${this.errorMsg ? `<div class="alert-banner alert-error">⚠️ ${this.escapeHtml(this.errorMsg)}</div>` : ''}

      <div class="sanger-workspace">`;

    if (!read) {
      html += `<div class="empty-state" style="padding: 48px 20px;">
        <div style="font-size: 30px; margin-bottom: 8px;">📈</div>
        <strong>Sanger Sequencing Verification &amp; .ab1 Chromatogram Viewer</strong>
        <p class="text-secondary" style="margin-top: 6px; max-width: 520px;">
          Upload a binary Applied Biosystems <code>.ab1</code> chromatogram, a <code>.fastq</code> file, or paste a
          Sanger sequencing read to inspect fluorescence traces, Phred quality scores, and align against
          <strong>${this.escapeHtml(state.plasmid.name)}</strong> with automatic SNP &amp; indel calling.
        </p>
      </div>`;
    } else {
      // Summary Metrics Row
      html += `<div class="sanger-metrics-row">
        <div class="sanger-metric">
          <span class="sanger-metric-lbl">Sample / Format</span>
          <span class="sanger-metric-val">${this.escapeHtml(read.sampleName)} <small>(${read.format})</small></span>
        </div>
        <div class="sanger-metric">
          <span class="sanger-metric-lbl">Read Length</span>
          <span class="sanger-metric-val">${read.sequence.length} bp</span>
        </div>
        <div class="sanger-metric">
          <span class="sanger-metric-lbl">Mean Quality</span>
          <span class="sanger-metric-val">Q${read.meanQuality}</span>
        </div>
        <div class="sanger-metric">
          <span class="sanger-metric-lbl">Alignment</span>
          <span class="sanger-metric-val">
            ${aln && aln.success ? `${aln.identity}% (${aln.orientation})` : '<span class="text-danger">No Hit</span>'}
          </span>
        </div>
        <div class="sanger-metric">
          <span class="sanger-metric-lbl">Plasmid Span</span>
          <span class="sanger-metric-val">
            ${aln && aln.success ? `${aln.refStart}..${aln.refEnd} bp` : '—'}
          </span>
        </div>
        <div class="sanger-metric">
          <span class="sanger-metric-lbl">Variants Called</span>
          <span class="sanger-metric-val ${aln && aln.success && aln.variants.length === 0 ? 'text-success' : 'text-danger'}">
            ${aln && aln.success ? (aln.variants.length === 0 ? '0 (100% Match)' : `${aln.variants.length} variant${aln.variants.length > 1 ? 's' : ''}`) : '—'}
          </span>
        </div>
      </div>`;

      // Chromatogram Canvas Card
      if (hasTraces) {
        html += `<div class="card sanger-card">
          <div class="sanger-card-header">
            <h4>4-Channel Fluorescence Chromatogram &amp; Phred Quality Profile</h4>
            <div class="chromatogram-legend">
              <span class="ch-pill ch-a">A</span>
              <span class="ch-pill ch-c">C</span>
              <span class="ch-pill ch-g">G</span>
              <span class="ch-pill ch-t">T</span>
              <span class="ch-pill ch-q">Phred Q (dashed = Q20)</span>
            </div>
          </div>
          <div class="chromatogram-scroller">
            <canvas id="sanger-chromatogram-canvas" height="210"></canvas>
          </div>
        </div>`;
      }

      // Alignment & Variant Calls
      if (aln && aln.success) {
        html += `<div class="card sanger-card">
          <h4>Variant Calls (${aln.variants.length})</h4>
          ${aln.variants.length === 0
            ? `<div class="crispr-good-banner">✓ Perfect sequence verification — zero SNPs, insertions, or deletions detected across ${aln.alignedLength} aligned bp.</div>`
            : `<table class="data-table">
                <thead>
                  <tr><th>Type</th><th>Plasmid Coord</th><th>Reference</th><th>Read Call</th><th>Phred Q</th><th>Action</th></tr>
                </thead>
                <tbody>
                  ${aln.variants.map(v => `<tr>
                    <td><span class="variant-badge variant-${v.type.toLowerCase()}">${v.type}</span></td>
                    <td><strong>${v.refPos} bp</strong></td>
                    <td><code>${v.refBase}</code></td>
                    <td><code class="text-danger">${v.readBase}</code></td>
                    <td>${v.quality !== null ? `Q${v.quality}` : '—'}</td>
                    <td><button class="btn btn-secondary btn-xs btn-variant-jump" data-pos="${v.refPos}">📍 Inspect bp ${v.refPos}</button></td>
                  </tr>`).join('')}
                </tbody>
              </table>`}
        </div>`;

        // Base-by-base Pairwise Alignment Viewer (blocks of 70 chars)
        html += `<div class="card sanger-card">
          <h4>Pairwise Reference Alignment (${aln.orientation} • ${aln.matches}/${aln.alignedLength} matches)</h4>
          <div class="sanger-alignment-blocks">
            ${this.renderAlignmentBlocks(aln)}
          </div>
        </div>`;
      } else if (aln && !aln.success) {
        html += `<div class="alert-banner alert-error">⚠️ ${this.escapeHtml(aln.error)}</div>`;
      }
    }

    html += `</div></div>`;
    this.container.innerHTML = html;
    this.attachEvents();
    if (hasTraces) {
      this.drawChromatogram();
    }
  }

  renderAlignmentBlocks(aln) {
    const blockLen = 70;
    let out = '';
    const refLen = state.plasmid.sequence.length || 1;
    let refCursor = aln.refStart;

    for (let i = 0; i < aln.alignedLength; i += blockLen) {
      const rChunk = aln.alignedRef.slice(i, i + blockLen);
      const mChunk = aln.matchLine.slice(i, i + blockLen);
      const qChunk = aln.alignedQuery.slice(i, i + blockLen);
      const startLabel = String(refCursor).padStart(5, ' ');

      let rHtml = '';
      let mHtml = '';
      let qHtml = '';
      for (let k = 0; k < rChunk.length; k++) {
        const isDiff = mChunk[k] !== '|';
        rHtml += isDiff ? `<span class="aln-diff">${rChunk[k]}</span>` : rChunk[k];
        mHtml += isDiff ? `<span class="aln-diff-bar">${mChunk[k]}</span>` : '|';
        qHtml += isDiff ? `<span class="aln-diff">${qChunk[k]}</span>` : qChunk[k];
        if (rChunk[k] !== '-') {
          refCursor = (refCursor % refLen) + 1;
        }
      }

      out += `<pre class="aln-block">Ref  ${startLabel}  ${rHtml}\n            ${mHtml}\nRead        ${qHtml}</pre>`;
    }
    return out;
  }

  drawChromatogram() {
    const canvas = this.container.querySelector('#sanger-chromatogram-canvas');
    const read = this.readData;
    if (!canvas || !read || !read.traces) return;

    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    const traces = read.traces;
    const totalPts = Math.max(traces.A.length, traces.C.length, traces.G.length, traces.T.length);
    if (totalPts === 0) return;

    const dpr = window.devicePixelRatio || 1;
    const cssWidth = Math.max(760, Math.round(totalPts * this.traceZoom));
    const cssHeight = 210;

    canvas.width = cssWidth * dpr;
    canvas.height = cssHeight * dpr;
    canvas.style.width = `${cssWidth}px`;
    canvas.style.height = `${cssHeight}px`;

    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    // Background
    ctx.fillStyle = isLight ? '#ffffff' : '#0b101b';
    ctx.fillRect(0, 0, cssWidth, cssHeight);

    // Compute peak max amplitude
    let maxVal = 100;
    for (const ch of ['A', 'C', 'G', 'T']) {
      for (let i = 0; i < traces[ch].length; i++) {
        if (traces[ch][i] > maxVal) maxVal = traces[ch][i];
      }
    }

    const qBandTop = 6;
    const qBandHeight = 36;
    const baseRowY = 56;
    const traceTop = 66;
    const traceBottom = cssHeight - 12;
    const traceHeight = traceBottom - traceTop;

    // Identify mismatch read positions (1-based on original read) to highlight in crimson
    const mismatchReadPositions = new Set();
    if (this.alignment && this.alignment.success) {
      const readLen = read.sequence.length;
      for (const v of this.alignment.variants) {
        if (v.readPos) {
          const origPos = this.alignment.strand === 1 ? v.readPos : (readLen - v.readPos + 1);
          mismatchReadPositions.add(origPos);
        }
      }
    }

    // Draw Q20 threshold line in quality band
    const q20Y = qBandTop + qBandHeight - (20 / 60) * qBandHeight;
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = isLight ? 'rgba(100,116,139,0.45)' : 'rgba(148,163,184,0.35)';
    ctx.beginPath();
    ctx.moveTo(0, q20Y);
    ctx.lineTo(cssWidth, q20Y);
    ctx.stroke();
    ctx.restore();

    // Draw Phred quality bars & base call letters at each peak location
    const baseColors = isLight
      ? { A: '#15803d', C: '#1d4ed8', G: '#111827', T: '#dc2626', N: '#64748b' }
      : { A: '#22c55e', C: '#38bdf8', G: '#f59e0b', T: '#f87171', N: '#94a3b8' };

    const peaks = read.peakLocations && read.peakLocations.length === read.sequence.length
      ? read.peakLocations
      : Array.from({ length: read.sequence.length }, (_, idx) => Math.round(((idx + 0.5) / read.sequence.length) * totalPts));

    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';

    for (let i = 0; i < read.sequence.length; i++) {
      const px = peaks[i] * this.traceZoom;
      const q = read.qualities[i] ?? 30;
      const barH = Math.min(qBandHeight, (q / 60) * qBandHeight);
      const isMismatch = mismatchReadPositions.has(i + 1);

      if (isMismatch) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
        ctx.fillRect(px - 7, 0, 14, cssHeight);
      }

      ctx.fillStyle = q >= 30
        ? (isLight ? 'rgba(14, 165, 233, 0.45)' : 'rgba(56, 189, 248, 0.45)')
        : (q >= 20 ? 'rgba(245, 158, 11, 0.55)' : 'rgba(239, 68, 68, 0.65)');
      ctx.fillRect(px - 3, qBandTop + qBandHeight - barH, 6, barH);

      const b = read.sequence[i];
      ctx.fillStyle = isMismatch ? '#ef4444' : (baseColors[b] || baseColors.N);
      ctx.fillText(b, px, baseRowY);

      if ((i + 1) % 10 === 0) {
        ctx.save();
        ctx.font = '9px monospace';
        ctx.fillStyle = isLight ? '#64748b' : '#94a3b8';
        ctx.fillText(String(i + 1), px, traceBottom + 10);
        ctx.restore();
      }
    }

    // Draw 4 fluorescence channels
    for (const ch of ['A', 'C', 'G', 'T']) {
      const arr = traces[ch];
      if (!arr || !arr.length) continue;
      ctx.beginPath();
      ctx.strokeStyle = baseColors[ch];
      ctx.lineWidth = 1.5;
      for (let x = 0; x < arr.length; x++) {
        const px = x * this.traceZoom;
        const py = traceBottom - (Math.max(0, arr[x]) / maxVal) * traceHeight;
        if (x === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }

  attachEvents() {
    const fileInput = this.container.querySelector('#sanger-file-input');
    this.container.querySelector('#btn-sanger-upload')?.addEventListener('click', () => {
      fileInput?.click();
    });

    fileInput?.addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (f) this.handleFileUpload(f);
      e.target.value = '';
    });

    this.container.querySelector('#btn-sanger-demo')?.addEventListener('click', () => {
      const demo = generateDemoSangerRead(state.plasmid.sequence, {
        length: 140,
        introduceSnp: true
      });
      this.loadRead(demo);
    });

    this.container.querySelector('#btn-sanger-paste-toggle')?.addEventListener('click', () => {
      const box = this.container.querySelector('#sanger-paste-box');
      if (box) box.style.display = box.style.display === 'none' ? 'block' : 'none';
    });

    this.container.querySelector('#btn-align-pasted-read')?.addEventListener('click', () => {
      const raw = this.container.querySelector('#sanger-paste-textarea')?.value || '';
      const seq = cleanDnaSequence(raw.split(/\r?\n/).filter(l => !l.startsWith('>')).join(''));
      if (seq.length < 10) {
        this.errorMsg = 'Please paste at least 10 valid DNA bases.';
        this.render();
        return;
      }
      this.loadRead({
        format: 'Pasted Read',
        sampleName: 'Pasted_Sanger_Read',
        sequence: seq,
        qualities: new Array(seq.length).fill(35),
        meanQuality: 35,
        peakLocations: [],
        traces: null
      });
    });

    this.container.querySelector('#sanger-zoom-range')?.addEventListener('input', (e) => {
      this.traceZoom = parseFloat(e.target.value) || 1.4;
      this.drawChromatogram();
    });

    this.container.querySelectorAll('.btn-variant-jump').forEach(btn => {
      btn.addEventListener('click', () => {
        const pos = parseInt(btn.dataset.pos, 10);
        if (!pos) return;
        state.setSelection(pos, pos);
        if (this.onNavigateToPos) this.onNavigateToPos(pos);
      });
    });
  }

  escapeHtml(str) {
    return (str || '').replace(/[&<>"']/g, m => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
  }
}
