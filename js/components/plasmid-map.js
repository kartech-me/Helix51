/**
 * Helix51 Interactive Circular & Linear Plasmid Map Component (SVG)
 * Features:
 * - Interactive Pan & Zoom engine (Mouse wheel zoom anchored at cursor, floating zoom controls, drag pan)
 * - Concentric collision-free feature tracks with directional arrowheads
 * - Variable-length staggered restriction enzyme leader lines & collision-free angular fan-out
 * - Interactive hover inspection with line highlighting, backbone cut indicator, and background dimming
 * - Rich cluster-aware tooltip displaying co-localized restriction sites (e.g. MCS)
 * - Synchronized selection highlighting with dual-strand Sequence Editor
 */

import { state } from '../state/plasmid-state.js';
import { calculateGcContent } from '../bio/dna-utils.js';
import { RESTRICTION_ENZYMES, findRestrictionSites } from '../bio/restriction-enzymes.js';

export class PlasmidMap {
  constructor(containerElement, tooltipElement) {
    this.container = containerElement;
    this.tooltip = tooltipElement;

    // Pan & Zoom State
    this.zoom = state.settings.zoom || 1.0;
    this.panX = 0;
    this.panY = 0;
    this.activeTool = 'select'; // 'select' | 'pan'
    this.isPanning = false;
    this.isDragging = false;
    this.isSpacePressed = false;
    this.panStart = { x: 0, y: 0 };
    this.panInitial = { x: 0, y: 0 };
    this.dragStartPos = 0;

    // Base coordinate space
    this.baseWidth = 900;
    this.baseHeight = 900;
    this.cx = 450;
    this.cy = 450;
    this.radius = 230;

    this.init();
  }

  init() {
    this.render();

    // Subscribe to state changes
    state.subscribe('plasmid:change', () => this.render());
    state.subscribe('selection:change', () => this.renderSelectionOnly());
    state.subscribe('settings:change', () => this.render());

    // Window resize listener
    window.addEventListener('resize', () => this.render());

    // Global keyboard shortcuts for Pan & Zoom
    window.addEventListener('keydown', (e) => {
      // Don't intercept when user is typing in form inputs
      if (e.target.matches('input, textarea, select')) return;

      // Only handle when map view is active
      const mapContainer = document.getElementById('view-map');
      if (!mapContainer || mapContainer.style.display === 'none') return;

      if (e.code === 'Space' && !this.isSpacePressed) {
        this.isSpacePressed = true;
        this.container.classList.add('space-pan');
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        this.zoomBy(1.25);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        this.zoomBy(1 / 1.25);
      } else if (e.key === '0' || e.key === 'Escape') {
        e.preventDefault();
        this.resetZoomAndPan();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') {
        this.isSpacePressed = false;
        this.container.classList.remove('space-pan');
      }
    });
  }

  render() {
    const plasmid = state.plasmid;
    const len = plasmid.sequence.length;
    if (!len) {
      this.container.innerHTML = `<div class="empty-state">No plasmid sequence loaded</div>`;
      return;
    }

    const cx = this.cx;
    const cy = this.cy;
    const radius = this.radius;

    // Filter restriction enzyme sites based on settings
    const activeEnzymes = state.settings.showEnzymes
      ? this.getFilteredSites(plasmid.sequence, plasmid.isCircular)
      : [];

    // Assign features to concentric tracks
    const tracks = state.settings.showFeatures
      ? this.layoutFeatureTracks(plasmid.features, len, plasmid.isCircular)
      : [];

    // Detect Day / Night theme
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';

    // 1. Controls Overlay HTML
    const overlayHtml = `
      <div class="map-controls-overlay">
        <div class="map-control-group zoom-group">
          <button class="map-ctrl-btn btn-zoom-in" title="Zoom In (+ or Scroll Up)">➕</button>
          <span class="map-zoom-label" title="Current Zoom (Click to reset)">${Math.round(this.zoom * 100)}%</span>
          <button class="map-ctrl-btn btn-zoom-out" title="Zoom Out (- or Scroll Down)">➖</button>
          <button class="map-ctrl-btn btn-zoom-fit" title="Reset Zoom &amp; Center (0 or Fit)">⤢ Fit</button>
        </div>
        <div class="map-control-group tool-group">
          <button class="map-ctrl-btn btn-tool-select ${this.activeTool === 'select' ? 'active' : ''}" title="Select Tool (Drag on plasmid to select sequence)">↖ Select</button>
          <button class="map-ctrl-btn btn-tool-pan ${this.activeTool === 'pan' ? 'active' : ''}" title="Pan Tool (Drag anywhere to move map)">✋ Pan</button>
        </div>
        <div class="map-control-group export-group">
          <button class="map-ctrl-btn btn-export-svg" title="Export Publication-Ready Vector SVG">📷 SVG</button>
          <button class="map-ctrl-btn btn-export-png" title="Export High-Resolution 2× Retina PNG">🖼️ PNG</button>
        </div>
      </div>
      <div class="map-hint-pill">
        <span>💡 Wheel to Zoom • Space+Drag or Right-Click to Pan</span>
      </div>
    `;

    // 2. SVG Graphics Canvas
    let svgHtml = `<svg id="plasmid-svg" width="100%" height="100%" viewBox="0 0 ${this.baseWidth} ${this.baseHeight}" xmlns="http://www.w3.org/2000/svg">`;
    svgHtml += `<defs>
      <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="3" result="blur" />
        <feComposite in="SourceGraphic" in2="blur" operator="over" />
      </filter>
      <radialGradient id="center-grad" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${isLight ? '#ffffff' : '#1e293b'}" stop-opacity="0.95"/>
        <stop offset="100%" stop-color="${isLight ? '#f1f5f9' : '#0f172a'}" stop-opacity="0.95"/>
      </radialGradient>
    </defs>`;

    // Center Circle & Plasmid Metadata
    svgHtml += `<circle cx="${cx}" cy="${cy}" r="${radius * 0.72}" fill="url(#center-grad)" stroke="${isLight ? '#cbd5e1' : '#334155'}" stroke-width="1.5" class="center-disk"/>`;
    svgHtml += `<g class="center-text" text-anchor="middle" pointer-events="none">
      <text x="${cx}" y="${cy - 22}" class="center-title">${this.escapeXml(plasmid.name)}</text>
      <text x="${cx}" y="${cy + 4}" class="center-subtitle">${len.toLocaleString()} bp • ${plasmid.isCircular ? 'Circular' : 'Linear'}</text>
      <text x="${cx}" y="${cy + 24}" class="center-meta">GC: ${calculateGcContent(plasmid.sequence)}%</text>
    </g>`;

    // Selection Highlight Arc (rendered below features)
    svgHtml += `<g id="selection-layer"></g>`;

    // Plasmid Ring Backbone
    svgHtml += `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="${isLight ? '#334155' : '#64748b'}" stroke-width="5" class="backbone-ring" />`;

    // Tick Marks and Base Numbers
    svgHtml += this.renderTicks(cx, cy, radius, len, isLight);

    // Feature Arcs on Concentric Tracks
    svgHtml += this.renderFeatures(cx, cy, radius, tracks, len, plasmid.isCircular);

    // Staggered Restriction Enzyme Cut Lines and Labels
    if (state.settings.showEnzymes) {
      svgHtml += this.renderEnzymeSites(cx, cy, radius, activeEnzymes, len, isLight);
    }

    svgHtml += `</svg>`;

    // Render into container
    this.container.innerHTML = overlayHtml + svgHtml;

    // Apply current zoom and pan to the SVG viewBox
    this.updateViewBox();

    // Attach event listeners for zoom controls, SVG pan, and hover
    this.attachControlsEvents();
    this.attachEvents(cx, cy, radius, len, activeEnzymes);
    this.renderSelectionOnly();
  }

  updateViewBox() {
    const svg = this.container.querySelector('#plasmid-svg');
    if (!svg) return;

    const vw = this.baseWidth / this.zoom;
    const vh = this.baseHeight / this.zoom;
    const minX = (this.cx + this.panX) - (vw / 2);
    const minY = (this.cy + this.panY) - (vh / 2);

    svg.setAttribute('viewBox', `${minX.toFixed(2)} ${minY.toFixed(2)} ${vw.toFixed(2)} ${vh.toFixed(2)}`);
  }

  updateZoomDisplay() {
    const label = this.container.querySelector('.map-zoom-label');
    if (label) {
      label.textContent = `${Math.round(this.zoom * 100)}%`;
    }
  }

  zoomBy(factor) {
    const oldZoom = this.zoom;
    const newZoom = Math.max(0.4, Math.min(6.0, oldZoom * factor));
    if (Math.abs(newZoom - oldZoom) < 0.001) return;

    this.zoom = newZoom;
    state.settings.zoom = newZoom;
    this.updateViewBox();
    this.updateZoomDisplay();
  }

  resetZoomAndPan() {
    this.zoom = 1.0;
    this.panX = 0;
    this.panY = 0;
    state.settings.zoom = 1.0;
    this.updateViewBox();
    this.updateZoomDisplay();
  }

  setTool(tool) {
    this.activeTool = tool;
    const selBtn = this.container.querySelector('.btn-tool-select');
    const panBtn = this.container.querySelector('.btn-tool-pan');
    if (selBtn && panBtn) {
      selBtn.classList.toggle('active', tool === 'select');
      panBtn.classList.toggle('active', tool === 'pan');
    }
    this.container.classList.toggle('pan-mode', tool === 'pan');
  }

  attachControlsEvents() {
    const btnZoomIn = this.container.querySelector('.btn-zoom-in');
    const btnZoomOut = this.container.querySelector('.btn-zoom-out');
    const btnZoomFit = this.container.querySelector('.btn-zoom-fit');
    const lblZoom = this.container.querySelector('.map-zoom-label');
    const btnSelect = this.container.querySelector('.btn-tool-select');
    const btnPan = this.container.querySelector('.btn-tool-pan');

    if (btnZoomIn) btnZoomIn.addEventListener('click', () => this.zoomBy(1.25));
    if (btnZoomOut) btnZoomOut.addEventListener('click', () => this.zoomBy(1 / 1.25));
    if (btnZoomFit) btnZoomFit.addEventListener('click', () => this.resetZoomAndPan());
    if (lblZoom) lblZoom.addEventListener('click', () => this.resetZoomAndPan());

    if (btnSelect) btnSelect.addEventListener('click', () => this.setTool('select'));
    if (btnPan) btnPan.addEventListener('click', () => this.setTool('pan'));

    const btnExportSvg = this.container.querySelector('.btn-export-svg');
    const btnExportPng = this.container.querySelector('.btn-export-png');
    if (btnExportSvg) btnExportSvg.addEventListener('click', () => this.exportMapSvg());
    if (btnExportPng) btnExportPng.addEventListener('click', () => this.exportMapPng());
  }

  /**
   * Build a standalone, print-ready SVG string with embedded typography and theme styles
   */
  buildStandaloneSvgString() {
    const svg = this.container.querySelector('#plasmid-svg');
    if (!svg) return null;

    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    const clone = svg.cloneNode(true);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(this.baseWidth));
    clone.setAttribute('height', String(this.baseHeight));
    clone.setAttribute('viewBox', `0 0 ${this.baseWidth} ${this.baseHeight}`);

    // Insert clean opaque canvas background rectangle as first child
    const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bgRect.setAttribute('x', '0');
    bgRect.setAttribute('y', '0');
    bgRect.setAttribute('width', String(this.baseWidth));
    bgRect.setAttribute('height', String(this.baseHeight));
    bgRect.setAttribute('fill', isLight ? '#ffffff' : '#0b0f17');
    clone.insertBefore(bgRect, clone.firstChild);

    // Embed self-contained styles so SVG renders identically in Illustrator, Inkscape, PowerPoint
    const styleEl = document.createElementNS('http://www.w3.org/2000/svg', 'style');
    styleEl.textContent = `
      text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
      .center-title { font-size: 20px; font-weight: 800; fill: ${isLight ? '#0f172a' : '#f8fafc'}; }
      .center-subtitle { font-size: 13px; font-weight: 600; fill: ${isLight ? '#475569' : '#94a3b8'}; }
      .center-meta { font-size: 11px; fill: ${isLight ? '#64748b' : '#64748b'}; }
      .tick-label { font-size: 10px; font-family: monospace; fill: ${isLight ? '#475569' : '#94a3b8'}; }
      .feature-label { font-size: 11px; font-weight: 700; fill: ${isLight ? '#0f172a' : '#f1f5f9'}; }
      .enzyme-label { font-size: 10px; font-weight: 600; font-family: monospace; fill: ${isLight ? '#b91c1c' : '#fbbf24'}; }
      .enzyme-label.enzyme-unique { font-weight: 700; }
      .enzyme-line { fill: none; stroke: ${isLight ? '#b91c1c' : '#f59e0b'}; stroke-width: 1.1; opacity: 0.85; }
    `;
    clone.insertBefore(styleEl, bgRect.nextSibling);

    const serializer = new XMLSerializer();
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + serializer.serializeToString(clone);
  }

  exportMapSvg() {
    const svgStr = this.buildStandaloneSvgString();
    if (!svgStr) return;
    const name = (state.plasmid.name || 'plasmid').replace(/[^a-zA-Z0-9_-]/g, '_');
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name}_map.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  exportMapPng() {
    const svgStr = this.buildStandaloneSvgString();
    if (!svgStr) return;
    const name = (state.plasmid.name || 'plasmid').replace(/[^a-zA-Z0-9_-]/g, '_');
    const scale = 2; // 2x Retina resolution
    const img = new Image();
    const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = this.baseWidth * scale;
      canvas.height = this.baseHeight * scale;
      const ctx = canvas.getContext('2d');
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, this.baseWidth, this.baseHeight);
      URL.revokeObjectURL(url);

      canvas.toBlob((pngBlob) => {
        if (!pngBlob) return;
        const pngUrl = URL.createObjectURL(pngBlob);
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = `${name}_map_2x.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(pngUrl);
      }, 'image/png');
    };
    img.src = url;
  }

  renderSelectionOnly() {
    const selLayer = this.container.querySelector('#selection-layer');
    if (!selLayer) return;

    const sel = state.selection;
    const len = state.plasmid.sequence.length;
    if (!sel.start || !sel.end || !len) {
      selLayer.innerHTML = '';
      return;
    }

    const cx = this.cx;
    const cy = this.cy;
    const radius = this.radius;

    const rInner = radius * 0.76;
    const rOuter = radius + 36;

    const startAngle = (sel.start - 1) / len * 2 * Math.PI - Math.PI / 2;
    let endAngle = (sel.end) / len * 2 * Math.PI - Math.PI / 2;
    if (endAngle <= startAngle) endAngle += 2 * Math.PI;

    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    const selFill = isLight ? 'rgba(14, 99, 156, 0.2)' : 'rgba(56, 189, 248, 0.22)';
    const selStroke = isLight ? '#0e639c' : '#38bdf8';

    const d = this.describeArcBand(cx, cy, rInner, rOuter, startAngle, endAngle);
    selLayer.innerHTML = `<path d="${d}" fill="${selFill}" stroke="${selStroke}" stroke-width="1.5" stroke-dasharray="3,3" class="selection-arc" />`;
  }

  renderTicks(cx, cy, radius, len, isLight) {
    let out = '<g class="ticks-group" pointer-events="none">';
    let step = 1000;
    if (len <= 1500) step = 200;
    else if (len <= 3000) step = 500;
    else if (len <= 10000) step = 1000;
    else step = 2000;

    const tickColor = isLight ? '#64748b' : '#94a3b8';
    const textColor = isLight ? '#475569' : '#94a3b8';

    for (let pos = 1; pos <= len; pos += step) {
      const angle = ((pos - 1) / len) * 2 * Math.PI - Math.PI / 2;
      const x1 = cx + (radius - 5) * Math.cos(angle);
      const y1 = cy + (radius - 5) * Math.sin(angle);
      const x2 = cx + (radius + 5) * Math.cos(angle);
      const y2 = cy + (radius + 5) * Math.sin(angle);

      // Coordinate text label
      const tx = cx + (radius - 18) * Math.cos(angle);
      const ty = cy + (radius - 18) * Math.sin(angle);

      out += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${tickColor}" stroke-width="1.5" />`;
      out += `<text x="${tx.toFixed(1)}" y="${(ty + 4).toFixed(1)}" text-anchor="middle" font-size="9" fill="${textColor}" font-family="sans-serif">${pos}</text>`;
    }
    out += '</g>';
    return out;
  }

  layoutFeatureTracks(features, totalLen, isCircular) {
    const tracks = [];
    const sorted = [...features].sort((a, b) => a.start - b.start);

    for (const f of sorted) {
      let placed = false;
      for (let t = 0; t < tracks.length; t++) {
        const last = tracks[t][tracks[t].length - 1];
        if (f.start > last.end + 5) {
          tracks[t].push(f);
          placed = true;
          break;
        }
      }
      if (!placed) {
        tracks.push([f]);
      }
    }
    return tracks;
  }

  renderFeatures(cx, cy, baseRadius, tracks, len, isCircular) {
    let out = '<g class="features-group">';
    const trackWidth = 14;
    const gap = 4;

    tracks.forEach((track, trackIdx) => {
      // Alternate tracks inside and outside backbone
      const offset = (trackIdx % 2 === 0 ? 1 : -1) * Math.ceil(trackIdx / 2) * (trackWidth + gap);
      const rCenter = baseRadius + offset;
      const rInner = rCenter - trackWidth / 2;
      const rOuter = rCenter + trackWidth / 2;

      track.forEach(f => {
        const startAngle = ((f.start - 1) / len) * 2 * Math.PI - Math.PI / 2;
        let endAngle = (f.end / len) * 2 * Math.PI - Math.PI / 2;
        if (f.start > f.end && isCircular) {
          endAngle += 2 * Math.PI;
        }

        const pathD = this.describeArrowArc(cx, cy, rInner, rOuter, startAngle, endAngle, f.strand);
        const color = f.color || '#4a90e2';
        const isSelected = state.activeFeatureId === f.id;

        out += `<path d="${pathD}" fill="${color}" stroke="${isSelected ? '#ffffff' : 'rgba(0,0,0,0.3)'}" stroke-width="${isSelected ? 2.5 : 1}"
          class="feature-arc" data-id="${f.id}" data-name="${this.escapeXml(f.name)}"
          data-type="${f.type}" data-range="${f.start}..${f.end}" data-notes="${this.escapeXml(f.notes || '')}" />`;
      });
    });

    out += '</g>';
    return out;
  }

  /**
   * Layout restriction enzyme sites with tiered leader lines and angular relaxation.
   * Staggers line lengths across 4 tiers (0, 1, 2, 3) and fans out outer label angles
   * to guarantee collision-free visibility even in high-density regions like Multiple Cloning Sites.
   */
  layoutEnzymeSites(sites, len) {
    if (!sites || sites.length === 0) return [];

    // Sort sites by cut position
    const sorted = [...sites].sort((a, b) => a.cutPosition - b.cutPosition);

    // Compute base cut angle in radians: [-PI/2, 3*PI/2)
    const items = sorted.map((s) => {
      const cutAngle = ((s.cutPosition - 1) / len) * 2 * Math.PI - Math.PI / 2;
      return {
        ...s,
        cutAngle,
        labelAngle: cutAngle,
        tier: 0
      };
    });

    // 1. Detect angular clusters and assign staggered tiers
    const CLUSTER_THRESH_RAD = 0.10; // ~5.7 degrees
    let currentTier = 0;

    for (let i = 0; i < items.length; i++) {
      if (i > 0) {
        let diff = items[i].cutAngle - items[i - 1].cutAngle;
        if (diff < 0) diff += 2 * Math.PI;
        if (diff < CLUSTER_THRESH_RAD) {
          // Stagger across 4 distinct tiers: 0 (short), 1 (medium), 2 (long), 3 (extra long)
          currentTier = (currentTier + 1) % 4;
        } else {
          currentTier = 0;
        }
      }
      items[i].tier = currentTier;
    }

    // 2. Monotonic forward fan-out for label angles to eliminate overlaps
    const MIN_LABEL_SEP = 0.052; // ~3.0 degrees
    for (let i = 1; i < items.length; i++) {
      const diff = items[i].labelAngle - items[i - 1].labelAngle;
      if (diff < MIN_LABEL_SEP) {
        items[i].labelAngle = items[i - 1].labelAngle + MIN_LABEL_SEP;
      }
    }

    // 3. Cluster re-centering: balance offsets so fanned-out labels center around the cluster
    let clusterStart = 0;
    for (let i = 0; i <= items.length; i++) {
      const isEnd = i === items.length || (i > 0 && (items[i].cutAngle - items[i - 1].cutAngle) > CLUSTER_THRESH_RAD);
      if (isEnd) {
        const clusterLen = i - clusterStart;
        if (clusterLen > 1) {
          const avgCut = items.slice(clusterStart, i).reduce((sum, it) => sum + it.cutAngle, 0) / clusterLen;
          const avgLabel = items.slice(clusterStart, i).reduce((sum, it) => sum + it.labelAngle, 0) / clusterLen;
          const offset = avgCut - avgLabel;
          for (let j = clusterStart; j < i; j++) {
            items[j].labelAngle += offset;
          }
        }
        clusterStart = i;
      }
    }

    return items;
  }

  renderEnzymeSites(cx, cy, radius, sites, len, isLight) {
    if (!sites || sites.length === 0) return '';

    // Layout sites with staggered tiers & fanned-out angles
    const layoutItems = this.layoutEnzymeSites(sites, len);

    let out = '<g class="enzymes-group" id="enzymes-layer">';
    const rTickStart = radius + 2;
    const rTickEnd = radius + 12;

    layoutItems.forEach((site) => {
      const isUnique = site.cutCount === 1;

      // Unique cutters: SnapGene red in Day mode (#b91c1c), gold in Night mode (#fbbf24)
      // Multi-cutters: dark slate in Day mode (#334155), muted slate in Night mode (#94a3b8)
      const color = isUnique
        ? (isLight ? '#b91c1c' : '#fbbf24')
        : (isLight ? '#334155' : '#94a3b8');

      // Staggered radial tier lengths: Tier 0 = +26px, Tier 1 = +48px, Tier 2 = +70px, Tier 3 = +92px
      const rTier = radius + 26 + (site.tier * 22);

      // 1. Cut position coordinates on ring backbone
      const cutX0 = cx + rTickStart * Math.cos(site.cutAngle);
      const cutY0 = cy + rTickStart * Math.sin(site.cutAngle);
      const cutX1 = cx + rTickEnd * Math.cos(site.cutAngle);
      const cutY1 = cy + rTickEnd * Math.sin(site.cutAngle);

      // 2. Staggered leader elbow coordinates at fanned-out angle
      const elbowX = cx + rTier * Math.cos(site.labelAngle);
      const elbowY = cy + rTier * Math.sin(site.labelAngle);

      // 3. Horizontal shelf for text alignment
      const isRight = Math.cos(site.labelAngle) >= 0;
      const shelfLen = 10;
      const shelfX = isRight ? (elbowX + shelfLen) : (elbowX - shelfLen);
      const shelfY = elbowY;

      // 4. Label coordinates and anchor
      const labelX = isRight ? (shelfX + 3) : (shelfX - 3);
      const labelY = shelfY + 3.5;
      const textAnchor = isRight ? 'start' : 'end';

      // Path: Backbone tick -> Angled leader to tiered radius -> Horizontal shelf to label
      const linePath = `M ${cutX0.toFixed(1)} ${cutY0.toFixed(1)} L ${cutX1.toFixed(1)} ${cutY1.toFixed(1)} L ${elbowX.toFixed(1)} ${elbowY.toFixed(1)} L ${shelfX.toFixed(1)} ${shelfY.toFixed(1)}`;

      out += `<g class="enzyme-site-item" data-enzyme="${site.enzyme}" data-pos="${site.cutPosition}" data-tier="${site.tier}">
        <path d="${linePath}" stroke="${color}" stroke-width="${isUnique ? 1.4 : 1.0}" fill="none" class="enzyme-line" />
        <circle cx="${cutX0.toFixed(1)}" cy="${cutY0.toFixed(1)}" r="2" fill="${color}" class="enzyme-tick" />
        <text x="${labelX.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="${textAnchor}" font-size="10" font-weight="${isUnique ? '700' : '500'}" fill="${color}" class="enzyme-label">${site.enzyme} (${site.cutPosition})</text>
      </g>`;
    });

    // Glowing cut indicator dot on plasmid backbone (activated on hover)
    out += `<circle id="hover-cut-indicator" cx="0" cy="0" r="4.5" fill="#38bdf8" stroke="#ffffff" stroke-width="1.5" style="display: none;" class="cut-indicator-dot" />`;
    out += '</g>';
    return out;
  }

  getFilteredSites(sequence, isCircular) {
    const allSites = findRestrictionSites(sequence, isCircular, RESTRICTION_ENZYMES);
    const countMap = new Map();
    allSites.forEach(s => countMap.set(s.enzyme, (countMap.get(s.enzyme) || 0) + 1));
    allSites.forEach(s => s.cutCount = countMap.get(s.enzyme));

    const filter = state.settings.enzymeFilter || 'unique';
    if (filter === 'unique' || filter === '1-cutter') {
      return allSites.filter(s => s.cutCount === 1);
    }
    if (filter === '1-2') {
      return allSites.filter(s => s.cutCount === 1 || s.cutCount === 2);
    }
    if (filter === '1-3') {
      return allSites.filter(s => s.cutCount >= 1 && s.cutCount <= 3);
    }
    if (filter === '2-cutters') {
      return allSites.filter(s => s.cutCount === 2);
    }
    if (filter === '3-cutters') {
      return allSites.filter(s => s.cutCount === 3);
    }
    if (filter === 'multi') {
      return allSites.filter(s => s.cutCount >= 4);
    }
    if (filter === '6-plus' || filter === '6-8') {
      return allSites.filter(s => s.site.length >= 6);
    }
    if (filter === '4-cutters') {
      return allSites.filter(s => s.site.length === 4);
    }
    if (filter === '8-cutters') {
      return allSites.filter(s => s.site.length === 8);
    }
    if (filter === 'blunt') {
      return allSites.filter(s => s.overhang === 'blunt');
    }
    if (filter === 'sticky') {
      return allSites.filter(s => s.overhang !== 'blunt');
    }
    return allSites;
  }

  describeArcBand(cx, cy, rInner, rOuter, startAngle, endAngle) {
    const x1 = cx + rOuter * Math.cos(startAngle);
    const y1 = cy + rOuter * Math.sin(startAngle);
    const x2 = cx + rOuter * Math.cos(endAngle);
    const y2 = cy + rOuter * Math.sin(endAngle);
    const x3 = cx + rInner * Math.cos(endAngle);
    const y3 = cy + rInner * Math.sin(endAngle);
    const x4 = cx + rInner * Math.cos(startAngle);
    const y4 = cy + rInner * Math.sin(startAngle);

    const largeArc = (endAngle - startAngle) > Math.PI ? 1 : 0;
    return `M ${x1} ${y1} A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${x2} ${y2} L ${x3} ${y3} A ${rInner} ${rInner} 0 ${largeArc} 0 ${x4} ${y4} Z`;
  }

  describeArrowArc(cx, cy, rInner, rOuter, startAngle, endAngle, strand) {
    const rMid = (rInner + rOuter) / 2;
    const span = endAngle - startAngle;
    const arrowSpan = Math.min(span * 0.35, 0.08);

    if (strand === 1) { // Forward arrow
      const bodyEnd = endAngle - arrowSpan;
      const largeArc = (bodyEnd - startAngle) > Math.PI ? 1 : 0;

      const p1 = [cx + rOuter * Math.cos(startAngle), cy + rOuter * Math.sin(startAngle)];
      const p2 = [cx + rOuter * Math.cos(bodyEnd), cy + rOuter * Math.sin(bodyEnd)];
      const tip = [cx + rMid * Math.cos(endAngle), cy + rMid * Math.sin(endAngle)];
      const p3 = [cx + rInner * Math.cos(bodyEnd), cy + rInner * Math.sin(bodyEnd)];
      const p4 = [cx + rInner * Math.cos(startAngle), cy + rInner * Math.sin(startAngle)];

      return `M ${p1[0]} ${p1[1]} A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${p2[0]} ${p2[1]} L ${tip[0]} ${tip[1]} L ${p3[0]} ${p3[1]} A ${rInner} ${rInner} 0 ${largeArc} 0 ${p4[0]} ${p4[1]} Z`;
    } else if (strand === -1) { // Reverse arrow
      const bodyStart = startAngle + arrowSpan;
      const largeArc = (endAngle - bodyStart) > Math.PI ? 1 : 0;

      const tip = [cx + rMid * Math.cos(startAngle), cy + rMid * Math.sin(startAngle)];
      const p1 = [cx + rOuter * Math.cos(bodyStart), cy + rOuter * Math.sin(bodyStart)];
      const p2 = [cx + rOuter * Math.cos(endAngle), cy + rOuter * Math.sin(endAngle)];
      const p3 = [cx + rInner * Math.cos(endAngle), cy + rInner * Math.sin(endAngle)];
      const p4 = [cx + rInner * Math.cos(bodyStart), cy + rInner * Math.sin(bodyStart)];

      return `M ${tip[0]} ${tip[1]} L ${p1[0]} ${p1[1]} A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${p2[0]} ${p2[1]} L ${p3[0]} ${p3[1]} A ${rInner} ${rInner} 0 ${largeArc} 0 ${p4[0]} ${p4[1]} Z`;
    }

    return this.describeArcBand(cx, cy, rInner, rOuter, startAngle, endAngle);
  }

  attachEvents(cx, cy, radius, len, sites) {
    const svg = this.container.querySelector('#plasmid-svg');
    if (!svg) return;

    // 1. Feature selection & hover tooltip
    svg.querySelectorAll('.feature-arc').forEach(el => {
      el.addEventListener('mouseenter', (e) => {
        const name = el.dataset.name;
        const type = el.dataset.type;
        const range = el.dataset.range;
        const notes = el.dataset.notes;
        this.showTooltip(e.clientX, e.clientY, `<strong>${name}</strong><br><span class="badge">${type}</span> ${range} bp<br>${notes ? '<small>' + notes + '</small>' : ''}`);
      });

      el.addEventListener('mouseleave', () => this.hideTooltip());

      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = el.dataset.id;
        state.selectFeature(id);
      });

      el.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        const id = el.dataset.id;
        state.selectFeature(id);
        if (window.app && window.app.switchTab) {
          window.app.switchTab('sequence');
        }
      });
    });

    // 2. Enhanced Restriction Enzyme Hover & Click Inspection
    this.attachEnzymeEvents(svg, sites, len, cx, cy, radius);

    // 3. Mouse Wheel Zoom (Anchored at mouse cursor)
    svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      const pt = this.getSvgCoordinates(svg, e);
      const factor = e.deltaY < 0 ? 1.15 : (1 / 1.15);
      const oldZoom = this.zoom;
      const newZoom = Math.max(0.4, Math.min(6.0, oldZoom * factor));
      if (Math.abs(newZoom - oldZoom) < 0.001) return;

      // Keep point under cursor invariant during zoom
      const currentCenterX = this.cx + this.panX;
      const currentCenterY = this.cy + this.panY;
      const k = 1 - (oldZoom / newZoom);
      this.panX += (pt.x - currentCenterX) * k;
      this.panY += (pt.y - currentCenterY) * k;

      this.zoom = newZoom;
      state.settings.zoom = newZoom;
      this.updateViewBox();
      this.updateZoomDisplay();
    }, { passive: false });

    // 4. MouseDown (Pan vs DNA Range Selection)
    svg.addEventListener('mousedown', (e) => {
      if (e.target.closest('.feature-arc') || e.target.closest('.enzyme-site-item')) return;

      const shouldPan = this.activeTool === 'pan' || this.isSpacePressed || e.button === 1 || e.button === 2;
      if (shouldPan) {
        this.isPanning = true;
        this.panStart = { x: e.clientX, y: e.clientY };
        this.panInitial = { x: this.panX, y: this.panY };
        this.container.classList.add('is-panning');
        e.preventDefault();
        return;
      }

      // Default Left-Click: DNA Sequence Range Selection
      if (e.button === 0) {
        const basePos = this.getSequencePositionFromEvent(svg, e, cx, cy, len);
        this.isDragging = true;
        this.dragStartPos = basePos;
        state.setSelection(basePos, basePos);
      }
    });

    // 5. Global MouseMove
    window.addEventListener('mousemove', (e) => {
      if (this.isPanning) {
        const dx = e.clientX - this.panStart.x;
        const dy = e.clientY - this.panStart.y;
        const rect = svg.getBoundingClientRect();
        const scale = (this.baseWidth / this.zoom) / Math.max(1, rect.width);

        this.panX = this.panInitial.x - (dx * scale);
        this.panY = this.panInitial.y - (dy * scale);
        this.updateViewBox();
        return;
      }

      if (this.isDragging) {
        const currentPos = this.getSequencePositionFromEvent(svg, e, cx, cy, len);
        const s = Math.min(this.dragStartPos, currentPos);
        const end = Math.max(this.dragStartPos, currentPos);
        state.setSelection(s, end);
      }
    });

    // 6. Global MouseUp
    window.addEventListener('mouseup', () => {
      if (this.isPanning) {
        this.isPanning = false;
        this.container.classList.remove('is-panning');
      }
      if (this.isDragging) {
        this.isDragging = false;
      }
    });

    // 7. Prevent Context Menu on right-click drag pan
    svg.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    // 8. Double-click on background resets zoom & pan
    svg.addEventListener('dblclick', (e) => {
      if (!e.target.closest('.feature-arc') && !e.target.closest('.enzyme-site-item')) {
        this.resetZoomAndPan();
      }
    });
  }

  attachEnzymeEvents(svg, sites, len, cx, cy, radius) {
    const layer = svg.querySelector('#enzymes-layer');
    const indicator = svg.querySelector('#hover-cut-indicator');

    svg.querySelectorAll('.enzyme-site-item').forEach(el => {
      const enzymeName = el.dataset.enzyme;
      const pos = parseInt(el.dataset.pos, 10);
      const siteData = sites.find(s => s.enzyme === enzymeName && s.cutPosition === pos);

      el.addEventListener('mouseenter', (e) => {
        // 1. Highlight line and label
        el.classList.add('is-hovered');
        if (layer) layer.classList.add('has-hovered-site');

        // 2. Pulse backbone cut position dot
        if (indicator) {
          const cutAngle = ((pos - 1) / len) * 2 * Math.PI - Math.PI / 2;
          const ix = cx + radius * Math.cos(cutAngle);
          const iy = cy + radius * Math.sin(cutAngle);
          indicator.setAttribute('cx', ix.toFixed(1));
          indicator.setAttribute('cy', iy.toFixed(1));
          indicator.style.display = 'block';
        }

        // 3. Detect nearby co-localized cut sites within +/- 25 bp (e.g. Multiple Cloning Site)
        const nearby = sites.filter(s => 
          Math.abs(s.cutPosition - pos) <= 25 && 
          !(s.enzyme === enzymeName && s.cutPosition === pos)
        );

        // 4. Construct rich cluster-aware tooltip
        const isUnique = siteData?.cutCount === 1;
        const countBadge = isUnique
          ? `<span class="badge badge-unique">⭐ Single Cutter (1 site)</span>`
          : `<span class="badge">${siteData?.cutCount || 1} Sites in Plasmid</span>`;

        let tooltipHtml = `
          <div class="enzyme-tooltip-header">
            <strong>${enzymeName}</strong>
            <span class="coord-pill">${pos.toLocaleString()} bp</span>
          </div>
          <div style="margin: 4px 0;">${countBadge}</div>
          <div class="tooltip-detail-row">
            <span class="detail-label">Recognition:</span>
            <span class="detail-val font-mono">${siteData?.site || ''}</span>
          </div>
          <div class="tooltip-detail-row">
            <span class="detail-label">Overhang:</span>
            <span class="detail-val">${siteData?.overhang === 'blunt' ? 'Blunt end' : siteData?.overhang + ' sticky overhang'}</span>
          </div>
        `;

        if (siteData?.methylation && siteData.methylation !== 'No') {
          tooltipHtml += `
            <div class="tooltip-detail-row">
              <span class="detail-label">Methylation:</span>
              <span class="detail-val text-warning">${siteData.methylation} sensitive</span>
            </div>
          `;
        }

        if (nearby.length > 0) {
          const clusterNames = nearby.slice(0, 6).map(n => 
            `<span class="cluster-tag">${n.enzyme} (${n.cutPosition})</span>`
          ).join(' ');
          const moreCount = nearby.length > 6 ? ` +${nearby.length - 6} more` : '';
          tooltipHtml += `
            <div class="tooltip-cluster-box">
              <div class="cluster-title">📍 Co-localized Cluster (${nearby.length + 1} sites within ±25 bp):</div>
              <div class="cluster-tags">${clusterNames}${moreCount}</div>
            </div>
          `;
        }

        tooltipHtml += `<div class="tooltip-action-hint">Click to select cut site in Sequence Editor</div>`;

        this.showTooltip(e.clientX, e.clientY, tooltipHtml);
      });

      el.addEventListener('mousemove', (e) => {
        if (this.tooltip && this.tooltip.style.display === 'block') {
          this.tooltip.style.left = `${e.clientX + 14}px`;
          this.tooltip.style.top = `${e.clientY + 14}px`;
        }
      });

      el.addEventListener('mouseleave', () => {
        el.classList.remove('is-hovered');
        if (layer) layer.classList.remove('has-hovered-site');
        if (indicator) indicator.style.display = 'none';
        this.hideTooltip();
      });

      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const recognitionLen = siteData?.site?.length || 6;
        state.setSelection(pos, pos + recognitionLen - 1);
      });

      el.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        const recognitionLen = siteData?.site?.length || 6;
        state.setSelection(pos, pos + recognitionLen - 1);
        if (window.app && window.app.switchTab) {
          window.app.switchTab('sequence');
        }
      });
    });
  }

  getSequencePositionFromEvent(svg, evt, cx, cy, len) {
    const pt = this.getSvgCoordinates(svg, evt);
    const angle = Math.atan2(pt.y - cy, pt.x - cx) + Math.PI / 2;
    const normAngle = (angle + 2 * Math.PI) % (2 * Math.PI);
    return Math.round((normAngle / (2 * Math.PI)) * len) + 1;
  }

  getSvgCoordinates(svg, evt) {
    const pt = svg.createSVGPoint();
    pt.x = evt.clientX;
    pt.y = evt.clientY;
    return pt.matrixTransform(svg.getScreenCTM().inverse());
  }

  showTooltip(x, y, html) {
    if (!this.tooltip) return;
    this.tooltip.innerHTML = html;
    this.tooltip.style.display = 'block';
    this.tooltip.style.left = `${x + 14}px`;
    this.tooltip.style.top = `${y + 14}px`;
  }

  hideTooltip() {
    if (this.tooltip) this.tooltip.style.display = 'none';
  }

  escapeXml(str) {
    return (str || '').replace(/[&<>"']/g, m => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
  }
}
