/**
 * Helix51 Virtual Agarose Gel Electrophoresis Simulator
 * Simulates logarithmic migration physics, standard DNA ladders,
 * custom digest and PCR lanes, and UV/Blue-light visualization.
 */

import { state } from '../state/plasmid-state.js';
import { simulateDigest } from '../bio/restriction-enzymes.js';

export const DNA_LADDERS = {
  '1kb_plus': {
    name: '1 kb Plus DNA Ladder',
    bands: [
      { size: 10000, intensity: 0.8 },
      { size: 8000, intensity: 0.7 },
      { size: 6000, intensity: 0.7 },
      { size: 5000, intensity: 0.7 },
      { size: 4000, intensity: 0.7 },
      { size: 3000, intensity: 1.0 }, // bright reference band
      { size: 2000, intensity: 0.7 },
      { size: 1500, intensity: 0.7 },
      { size: 1000, intensity: 1.0 }, // bright reference band
      { size: 850, intensity: 0.6 },
      { size: 650, intensity: 0.6 },
      { size: 500, intensity: 0.9 }, // bright reference band
      { size: 400, intensity: 0.5 },
      { size: 300, intensity: 0.5 },
      { size: 200, intensity: 0.4 },
      { size: 100, intensity: 0.4 }
    ]
  },
  '100bp': {
    name: '100 bp DNA Ladder',
    bands: [
      { size: 1517, intensity: 0.6 },
      { size: 1200, intensity: 0.6 },
      { size: 1000, intensity: 1.0 },
      { size: 900, intensity: 0.6 },
      { size: 800, intensity: 0.6 },
      { size: 700, intensity: 0.6 },
      { size: 600, intensity: 0.6 },
      { size: 500, intensity: 1.0 },
      { size: 400, intensity: 0.6 },
      { size: 300, intensity: 0.6 },
      { size: 200, intensity: 0.5 },
      { size: 100, intensity: 0.5 }
    ]
  }
};

export class GelSimulator {
  constructor(containerElement, tooltipElement) {
    this.container = containerElement;
    this.tooltip = tooltipElement;
    this.ladderType = '1kb_plus';
    this.gelConcentration = 1.0; // 0.8%, 1.0%, 1.5%, 2.0%
    this.gelTheme = 'uv'; // 'uv' (orange/pink), 'blue' (cyan), 'grayscale'
    this.customLanes = [];

    this.init();
  }

  init() {
    this.render();
    state.subscribe('plasmid:change', () => this.render());
  }

  loadDigestInLane(label, fragments) {
    this.customLanes.push({
      label,
      bands: fragments.map(f => ({
        size: f.size,
        intensity: Math.min(1.0, Math.max(0.4, Math.sqrt(f.size / 2000))),
        label: `${f.size} bp (${f.leftCutBy} / ${f.rightCutBy})`
      }))
    });
    this.render();
  }

  render() {
    const plasmid = state.plasmid;
    const seqLen = plasmid.sequence.length;

    // Default lanes if no custom lanes added
    const lanes = [];

    // Lane 1: Ladder
    lanes.push({
      label: 'Ladder',
      bands: DNA_LADDERS[this.ladderType].bands.map(b => ({
        size: b.size,
        intensity: b.intensity,
        label: `${b.size} bp`
      }))
    });

    // Lane 2: Uncut Plasmid
    if (seqLen > 0) {
      lanes.push({
        label: 'Uncut Plasmid',
        bands: [
          { size: Math.round(seqLen * 0.7), intensity: 0.9, label: `Supercoiled (~${Math.round(seqLen * 0.7)} bp)` },
          { size: seqLen, intensity: 0.4, label: `Nicked Circular (${seqLen} bp)` }
        ]
      });
    }

    // Lane 3: EcoRI Single Digest (Linear)
    if (seqLen > 0) {
      const ecoFragments = simulateDigest(plasmid.sequence, ['EcoRI'], plasmid.isCircular);
      lanes.push({
        label: 'EcoRI Digest',
        bands: ecoFragments.map(f => ({
          size: f.size,
          intensity: 1.0,
          label: `${f.size} bp (EcoRI)`
        }))
      });
    }

    // Lane 4: EcoRI + BamHI Double Digest
    if (seqLen > 0) {
      const doubleFragments = simulateDigest(plasmid.sequence, ['EcoRI', 'BamHI'], plasmid.isCircular);
      lanes.push({
        label: 'EcoRI + BamHI',
        bands: doubleFragments.map(f => ({
          size: f.size,
          intensity: Math.min(1.0, Math.max(0.4, Math.sqrt(f.size / 1500))),
          label: `${f.size} bp (${f.leftCutBy} / ${f.rightCutBy})`
        }))
      });
    }

    // Additional custom digest lanes
    this.customLanes.forEach(c => lanes.push(c));

    let html = `<div class="gel-simulator-panel">
      <div class="panel-header-toolbar">
        <div class="gel-controls">
          <label>Ladder:</label>
          <select id="gel-ladder-select">
            <option value="1kb_plus" ${this.ladderType === '1kb_plus' ? 'selected' : ''}>1 kb Plus DNA Ladder</option>
            <option value="100bp" ${this.ladderType === '100bp' ? 'selected' : ''}>100 bp DNA Ladder</option>
          </select>

          <label>Agarose %:</label>
          <select id="gel-conc-select">
            <option value="0.8" ${this.gelConcentration === 0.8 ? 'selected' : ''}>0.8% (Large Plasmids > 5kb)</option>
            <option value="1.0" ${this.gelConcentration === 1.0 ? 'selected' : ''}>1.0% (Standard 1-5kb)</option>
            <option value="1.5" ${this.gelConcentration === 1.5 ? 'selected' : ''}>1.5% (Small 200-1500bp)</option>
            <option value="2.0" ${this.gelConcentration === 2.0 ? 'selected' : ''}>2.0% (Oligos < 500bp)</option>
          </select>

          <label>Visualization:</label>
          <select id="gel-theme-select">
            <option value="uv" ${this.gelTheme === 'uv' ? 'selected' : ''}>UV Transilluminator (EtBr / GelRed)</option>
            <option value="blue" ${this.gelTheme === 'blue' ? 'selected' : ''}>Blue Light (GelGreen / SYBR Safe)</option>
            <option value="grayscale" ${this.gelTheme === 'grayscale' ? 'selected' : ''}>Grayscale</option>
          </select>
        </div>

        <div class="gel-actions">
          <button id="clear-custom-lanes-btn" class="btn btn-secondary">Reset Lanes</button>
        </div>
      </div>

      <div class="gel-viewport-container theme-${this.gelTheme}">
        ${this.renderGelCanvas(lanes)}
      </div>
    </div>`;

    this.container.innerHTML = html;
    this.attachEvents();
  }

  renderGelCanvas(lanes) {
    const laneWidth = 72;
    const laneGap = 16;
    const gelHeight = 520;
    const gelPaddingTop = 60;
    const gelPaddingBottom = 30;
    const gelPaddingLeft = 40;

    const totalWidth = gelPaddingLeft * 2 + lanes.length * (laneWidth + laneGap);

    let svg = `<svg class="gel-svg" width="${totalWidth}" height="${gelHeight}" viewBox="0 0 ${totalWidth} ${gelHeight}">`;

    // Gel slab background
    svg += `<rect x="15" y="15" width="${totalWidth - 30}" height="${gelHeight - 30}" rx="6" class="gel-slab" />`;

    // Render wells & lanes
    lanes.forEach((lane, laneIdx) => {
      const x = gelPaddingLeft + laneIdx * (laneWidth + laneGap);

      // Well rectangle at the top
      svg += `<rect x="${x + 6}" y="${gelPaddingTop - 25}" width="${laneWidth - 12}" height="14" rx="2" class="gel-well" />`;

      // Lane title text
      svg += `<text x="${x + laneWidth / 2}" y="${gelPaddingTop - 34}" text-anchor="middle" class="gel-lane-label">${this.escapeXml(lane.label)}</text>`;

      // Bands in lane
      lane.bands.forEach(band => {
        const y = this.calculateMigrationY(band.size, gelPaddingTop, gelHeight - gelPaddingBottom);
        const opacity = band.intensity || 0.8;

        svg += `<rect x="${x + 8}" y="${y}" width="${laneWidth - 16}" height="4.5" rx="1.5"
          class="dna-band" style="opacity: ${opacity};"
          data-size="${band.size}" data-label="${this.escapeXml(band.label || `${band.size} bp`)}" />`;

        // If it's the ladder lane, add text size label on the left
        if (laneIdx === 0 && (band.size >= 1000 || band.size === 500 || band.size === 100)) {
          svg += `<text x="${x - 4}" y="${y + 4}" text-anchor="end" class="ladder-mark-text">${band.size >= 1000 ? band.size / 1000 + 'kb' : band.size + 'bp'}</text>`;
        }
      });
    });

    svg += `</svg>`;
    return svg;
  }

  calculateMigrationY(sizeBp, yTop, yBottom) {
    // Distance from well is proportional to -log10(sizeBp)
    // Range: 10,000 bp (near top) to 100 bp (near bottom)
    const logMin = Math.log10(100);
    const logMax = Math.log10(12000);
    const clampedSize = Math.max(100, Math.min(12000, sizeBp));
    const logVal = Math.log10(clampedSize);

    // Linear interpolation based on -log
    const fraction = (logMax - logVal) / (logMax - logMin);
    // Non-linear power factor for gel concentration effect
    const concFactor = Math.pow(fraction, this.gelConcentration * 0.9);

    return yTop + concFactor * (yBottom - yTop);
  }

  attachEvents() {
    // Controls
    const ladderSel = this.container.querySelector('#gel-ladder-select');
    if (ladderSel) {
      ladderSel.addEventListener('change', (e) => {
        this.ladderType = e.target.value;
        this.render();
      });
    }

    const concSel = this.container.querySelector('#gel-conc-select');
    if (concSel) {
      concSel.addEventListener('change', (e) => {
        this.gelConcentration = parseFloat(e.target.value);
        this.render();
      });
    }

    const themeSel = this.container.querySelector('#gel-theme-select');
    if (themeSel) {
      themeSel.addEventListener('change', (e) => {
        this.gelTheme = e.target.value;
        this.render();
      });
    }

    // Reset lanes button
    const clearBtn = this.container.querySelector('#clear-custom-lanes-btn');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        this.customLanes = [];
        this.render();
      });
    }

    // Band tooltips
    this.container.querySelectorAll('.dna-band').forEach(band => {
      band.addEventListener('mouseenter', (e) => {
        if (!this.tooltip) return;
        const label = band.dataset.label;
        this.tooltip.innerHTML = `<strong>${label}</strong>`;
        this.tooltip.style.display = 'block';
        this.tooltip.style.left = `${e.clientX + 10}px`;
        this.tooltip.style.top = `${e.clientY + 10}px`;
      });
      band.addEventListener('mouseleave', () => {
        if (this.tooltip) this.tooltip.style.display = 'none';
      });
    });
  }

  escapeXml(str) {
    return (str || '').replace(/[&<>"']/g, m => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
  }
}
