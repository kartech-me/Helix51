/**
 * Helix51 Synchronized DNA Sequence Editor Component
 * Dual-strand sequence visualization, coordinate ruler, multi-frame translation (+1, +2, +3, -1, -2, -3),
 * feature ribbons, live in-line editing with IUPAC validation, and smooth scrolling navigation.
 */

import { state } from '../state/plasmid-state.js';
import { complement, reverseComplement, translateCodon, cleanDnaSequence, AA_NAMES } from '../bio/dna-utils.js';
import { RESTRICTION_ENZYMES, findRestrictionSites, getCutDetails } from '../bio/restriction-enzymes.js';

export class SequenceEditor {
  constructor(containerElement) {
    this.container = containerElement;
    this.lineLength = 60; // 60 bases per block line
    this.isSelecting = false;
    this.selectAnchor = 1;
    this.cursorPos = 1;
    this.currentSites = [];
    this.activeEnzymeKey = null;
    this.activeCutDetails = null;

    this.init();
  }

  init() {
    this.render();
    state.subscribe('plasmid:change', () => {
      this.activeEnzymeKey = null;
      this.activeCutDetails = null;
      this.render();
    });
    state.subscribe('selection:change', () => this.updateSelectionVisuals());
    state.subscribe('settings:change', () => this.render());
    window.addEventListener('mouseup', () => {
      this.isSelecting = false;
      this.isAASelecting = false;
    });
    this.attachGlobalKeyboard();
  }

  render() {
    const plasmid = state.plasmid;
    const seq = plasmid.sequence;
    const len = seq.length;

    if (!len) {
      this.container.innerHTML = `<div class="empty-state">No sequence available to display</div>`;
      return;
    }

    const comp = complement(seq);
    const sites = this.getFilteredSites(seq, plasmid.isCircular);
    this.currentSites = sites;

    // Re-sync active enzyme if still present in filtered sites
    if (this.activeEnzymeKey) {
      const matchingSite = sites.find(s => this.getEnzymeSiteKey(s) === this.activeEnzymeKey);
      if (matchingSite) {
        this.activeCutDetails = getCutDetails(matchingSite, seq, plasmid.isCircular);
      } else {
        this.activeEnzymeKey = null;
        this.activeCutDetails = null;
      }
    }

    let html = `<div class="sequence-view-container" tabindex="0">`;

    // Render in blocks of 60 nucleotides
    for (let lineStart = 1; lineStart <= len; lineStart += this.lineLength) {
      const lineEnd = Math.min(lineStart + this.lineLength - 1, len);
      const chunkFwd = seq.substring(lineStart - 1, lineEnd);
      const chunkRev = comp.substring(lineStart - 1, lineEnd);

      html += `<div class="sequence-block" data-line-start="${lineStart}" data-line-end="${lineEnd}">`;

      // 1. Feature annotation ribbons for this block
      if (state.settings.showFeatures) {
        html += this.renderBlockFeatures(lineStart, lineEnd, plasmid.features, len);
      }

      // 2. Restriction enzyme tags for this block
      if (state.settings.showEnzymes) {
        html += this.renderBlockEnzymes(lineStart, lineEnd, sites);
      }

      // 3. Forward translations based on user settings (+1, +2, +3)
      if (state.settings.showTranslations) {
        const fSetting = state.settings.translationFrames || '+1,+2';
        if (fSetting === '+1') {
          html += this.renderForwardFrame(lineStart, lineEnd, seq, 1);
        } else if (fSetting === '+1,+2') {
          html += this.renderForwardFrame(lineStart, lineEnd, seq, 1);
          html += this.renderForwardFrame(lineStart, lineEnd, seq, 2);
        } else if (fSetting === '+1,+2,+3' || fSetting === 'all6') {
          html += this.renderForwardFrame(lineStart, lineEnd, seq, 1);
          html += this.renderForwardFrame(lineStart, lineEnd, seq, 2);
          html += this.renderForwardFrame(lineStart, lineEnd, seq, 3);
        }
      }

      // 4. Coordinate Ruler
      html += this.renderBlockRuler(lineStart, lineEnd);

      // 5. Forward DNA Strand (5' -> 3')
      html += `<div class="strand-line forward-strand">
        <span class="strand-label">5'</span>
        <span class="bases-row" data-strand="fwd">${this.renderBasesSpans(chunkFwd, lineStart)}</span>
        <span class="strand-label">3'</span>
      </div>`;

      // 6. Reverse DNA Strand (3' -> 5')
      if (state.settings.showBothStrands) {
        html += `<div class="strand-line reverse-strand">
          <span class="strand-label">3'</span>
          <span class="bases-row" data-strand="rev">${this.renderBasesSpans(chunkRev, lineStart)}</span>
          <span class="strand-label">5'</span>
        </div>`;
      }

      // 7. Reverse translations if All 6 Frames selected
      if (state.settings.showTranslations && state.settings.translationFrames === 'all6') {
        html += this.renderReverseFrame(lineStart, lineEnd, seq, 1);
        html += this.renderReverseFrame(lineStart, lineEnd, seq, 2);
        html += this.renderReverseFrame(lineStart, lineEnd, seq, 3);
      }

      html += `</div>`; // .sequence-block
    }

    html += `</div>`;
    html += `<div class="enzyme-cut-card" id="enzyme-cut-card" style="display: none;" role="dialog" aria-label="Restriction Enzyme Cut Inspector"></div>`;
    this.container.innerHTML = html;

    this.attachBlockEvents();
    this.updateSelectionVisuals();
    this.applyEnzymeCutVisuals();
  }

  renderBasesSpans(chunk, startPos) {
    let out = '';
    for (let i = 0; i < chunk.length; i++) {
      const pos = startPos + i;
      out += `<span class="base-char" data-pos="${pos}">${chunk[i]}</span>`;
    }
    return out;
  }

  renderBlockRuler(start, end) {
    let out = `<div class="ruler-line"><span class="strand-label"></span><span class="ruler-row">`;
    for (let pos = start; pos <= end; pos++) {
      if (pos % 10 === 1) {
        const numStr = String(pos);
        out += `<span class="ruler-num" style="left: ${(pos - start) * 14}px">${numStr}</span>`;
      }
      out += `<span class="ruler-tick ${pos % 10 === 0 ? 'tick-major' : ''}"></span>`;
    }
    out += `</span><span class="strand-label"></span></div>`;
    return out;
  }

  renderBlockFeatures(start, end, features, plasmidLen) {
    const overlapping = features.filter(f => {
      if (f.start <= f.end) {
        return f.start <= end && f.end >= start;
      }
      // circular wrap
      return (f.start <= end || f.end >= start);
    });

    if (overlapping.length === 0) return '';

    let out = `<div class="feature-ribbons-container">`;
    for (const f of overlapping) {
      const segStart = Math.max(start, f.start);
      const segEnd = Math.min(end, f.end);
      const leftCol = segStart - start;
      const widthCols = Math.max(1, segEnd - segStart + 1);

      const color = f.color || '#4a90e2';
      const isSelected = state.activeFeatureId === f.id;

      out += `<div class="feature-ribbon ${isSelected ? 'selected' : ''}" style="margin-left: ${leftCol * 14}px; width: ${widthCols * 14}px; background-color: ${color};"
        data-id="${f.id}" title="${f.name} (${f.type}) ${f.start}..${f.end} bp">
        <span class="ribbon-text">${f.name}</span>
      </div>`;
    }
    out += `</div>`;
    return out;
  }

  getEnzymeSiteKey(s) {
    return `${s.enzyme}:${s.start}:${s.cutPosition}:${s.strand || 1}`;
  }

  renderBlockEnzymes(start, end, sites) {
    const indexedSites = [];
    for (let i = 0; i < sites.length; i++) {
      const s = sites[i];
      if (s.cutPosition >= start && s.cutPosition <= end) {
        indexedSites.push({ site: s, idx: i });
      }
    }
    if (indexedSites.length === 0) return '';

    // Pack nearby badges into non-overlapping lanes (important for MCS regions)
    const lanes = [];
    const placed = indexedSites.map(({ site, idx }) => {
      const leftCol = site.cutPosition - start;
      const estimatedCols = Math.max(5, Math.ceil((site.enzyme.length + 3) * 0.65));
      const badgeLeft = leftCol - estimatedCols / 2;
      const badgeRight = leftCol + estimatedCols / 2;

      let laneIdx = 0;
      while (laneIdx < lanes.length) {
        const overlaps = lanes[laneIdx].some(b => badgeLeft < b.right + 0.8 && badgeRight > b.left - 0.8);
        if (!overlaps) break;
        laneIdx++;
      }
      if (!lanes[laneIdx]) lanes[laneIdx] = [];
      lanes[laneIdx].push({ left: badgeLeft, right: badgeRight });
      return { site, idx, leftCol, laneIdx };
    });

    const laneHeight = 20;
    const trackHeight = Math.max(20, lanes.length * laneHeight);

    let out = `<div class="enzymes-track-container" style="height: ${trackHeight}px;">`;
    out += `<span class="strand-label"></span><span class="enzymes-row">`;
    for (const { site: s, idx, leftCol, laneIdx } of placed) {
      const key = this.getEnzymeSiteKey(s);
      const isActive = this.activeEnzymeKey === key;
      const overhangHint = s.overhang === 'blunt' ? 'Blunt' : `${s.overhang} sticky`;
      const topPx = (lanes.length - 1 - laneIdx) * laneHeight;
      out += `<button type="button" class="enzyme-badge ${isActive ? 'active' : ''}"
        style="left: ${leftCol * 14}px; top: ${topPx}px;"
        data-site-idx="${idx}"
        data-enzyme-key="${key}"
        title="${s.enzyme} (${s.site}) • ${overhangHint} • Click to view recognition bases & cut site">
        ↓ ${s.enzyme}
      </button>`;
    }
    out += `</span><span class="strand-label"></span></div>`;
    return out;
  }

  /**
   * Render forward reading frame (+1, +2, or +3) with full codon positioning
   */
  renderForwardFrame(start, end, fullSeq, frame) {
    let out = `<div class="translation-line frame-${frame}"><span class="strand-label frame-label">+${frame}</span><span class="amino-row">`;
    const scanStart = Math.max(frame, start - 2);

    for (let pos = scanStart; pos <= end; pos++) {
      if ((pos - frame) % 3 === 0) {
        if (pos + 2 <= fullSeq.length) {
          const codon = fullSeq.substring(pos - 1, pos + 2);
          const aa = translateCodon(codon);
          const aaMeta = AA_NAMES[aa] || { full: aa, three: aa };

          const isLeftPartial = pos < start;
          const isRightPartial = pos + 2 > end;
          const visibleStart = Math.max(start, pos);
          const visibleEnd = Math.min(end, pos + 2);
          const leftPx = (visibleStart - start) * 14;
          const widthPx = (visibleEnd - visibleStart + 1) * 14;

          let partialClass = '';
          if (isLeftPartial) partialClass = 'partial-left';
          if (isRightPartial) partialClass = 'partial-right';

          const aaLabel = state.settings.threeLetterCodes ? (aaMeta.three || aa) : aa;
          out += `<span class="aa-char aa-${aa} ${partialClass} ${state.settings.threeLetterCodes ? 'three-letter' : ''}" style="left: ${leftPx}px; width: ${widthPx}px;"
            data-codon-start="${pos}" data-codon-end="${pos + 2}" data-frame="+${frame}" data-aa="${aa}"
            title="Frame +${frame}: ${codon} → ${aaMeta.three} (${aaMeta.full}) • Bases: ${pos}..${pos + 2}">
            ${aaLabel}
          </span>`;
        }
      }
    }
    out += `</span><span class="strand-label"></span></div>`;
    return out;
  }

  /**
   * Render reverse reading frame (-1, -2, or -3) with reverse-complement codons
   */
  renderReverseFrame(start, end, fullSeq, frameNum) {
    let out = `<div class="translation-line frame--${frameNum}"><span class="strand-label frame-label">-${frameNum}</span><span class="amino-row">`;
    const len = fullSeq.length;
    const scanStart = Math.min(len, end + 2);
    const scanEnd = Math.max(1, start);

    for (let topEnd = scanStart; topEnd >= scanEnd; topEnd--) {
      if (((len - frameNum + 1) - topEnd) % 3 === 0 && topEnd - 2 >= 1) {
        const topTriplet = fullSeq.substring(topEnd - 3, topEnd);
        const botCodon = reverseComplement(topTriplet);
        const aa = translateCodon(botCodon);
        const aaMeta = AA_NAMES[aa] || { full: aa, three: aa };

        const codonStart = topEnd - 2;
        const codonEnd = topEnd;
        const visibleStart = Math.max(start, codonStart);
        const visibleEnd = Math.min(end, codonEnd);

        if (visibleStart <= visibleEnd) {
          const leftPx = (visibleStart - start) * 14;
          const widthPx = (visibleEnd - visibleStart + 1) * 14;
          const isLeftPartial = codonStart < start;
          const isRightPartial = codonEnd > end;
          let partialClass = '';
          if (isLeftPartial) partialClass = 'partial-left';
          if (isRightPartial) partialClass = 'partial-right';

          const aaLabel = state.settings.threeLetterCodes ? (aaMeta.three || aa) : aa;
          out += `<span class="aa-char aa-${aa} ${partialClass} ${state.settings.threeLetterCodes ? 'three-letter' : ''}" style="left: ${leftPx}px; width: ${widthPx}px;"
            data-codon-start="${codonStart}" data-codon-end="${codonEnd}" data-frame="-${frameNum}" data-aa="${aa}"
            title="Frame -${frameNum}: ${botCodon} → ${aaMeta.three} (${aaMeta.full}) • Bases: ${codonStart}..${codonEnd}">
            ${aaLabel}
          </span>`;
        }
      }
    }
    out += `</span><span class="strand-label"></span></div>`;
    return out;
  }

  getFilteredSites(sequence, isCircular) {
    if (!state.settings.showEnzymes) return [];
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

  updateSelectionVisuals() {
    const sel = state.selection;
    const allBases = this.container.querySelectorAll('.base-char');
    allBases.forEach(el => {
      const pos = parseInt(el.dataset.pos, 10);
      if (sel.start && sel.end) {
        let isSel = false;
        if (sel.start <= sel.end) {
          isSel = pos >= sel.start && pos <= sel.end;
        } else {
          isSel = pos >= sel.start || pos <= sel.end;
        }
        if (isSel) {
          el.classList.add('selected-base');
        } else {
          el.classList.remove('selected-base');
        }
      } else {
        el.classList.remove('selected-base');
      }

      if (pos === this.cursorPos) {
        el.classList.add('cursor-base');
      } else {
        el.classList.remove('cursor-base');
      }
    });

    // Update Amino Acid visual highlights
    const allAAs = this.container.querySelectorAll('.aa-char');
    allAAs.forEach(el => {
      const cStart = parseInt(el.dataset.codonStart, 10);
      const cEnd = parseInt(el.dataset.codonEnd, 10);
      if (sel.start && sel.end && cStart && cEnd) {
        let isSel = false;
        if (sel.start <= sel.end) {
          // Codon intersects the selected DNA nucleotide span
          isSel = (cStart <= sel.end && cEnd >= sel.start);
        } else {
          // Circular selection
          isSel = (cStart <= sel.end || cEnd >= sel.start);
        }
        if (isSel) {
          el.classList.add('selected-aa');
        } else {
          el.classList.remove('selected-aa');
        }
      } else {
        el.classList.remove('selected-aa');
      }
    });

    // Auto-scroll selected region or cursor into view (only if container is active and not dragging)
    if (this.container.offsetParent !== null) {
      this.scrollToCursor();
    }
  }

  /**
   * Scroll sequence viewport to the currently selected region or cursor position.
   * Accurately calculates the exact scrollTop on .sequence-view-container to center
   * the selected block in view and flashes an orientation pulse.
   */
  scrollToSelection(alignCenter = true, highlightPulse = false) {
    if (this.isSelecting) return;
    const scroller = this.container.querySelector('.sequence-view-container');
    if (!scroller) return;

    const sel = state.selection;
    const targetPos = (sel && sel.start) ? sel.start : this.cursorPos;
    if (!targetPos) return;

    const lineStart = Math.floor((targetPos - 1) / this.lineLength) * this.lineLength + 1;
    const targetBlock = scroller.querySelector(`.sequence-block[data-line-start="${lineStart}"]`);
    const targetBase = scroller.querySelector(`.base-char[data-pos="${targetPos}"]`);
    const elToScroll = targetBase || targetBlock;

    if (!elToScroll) return;

    const scrollerRect = scroller.getBoundingClientRect();
    const targetRect = elToScroll.getBoundingClientRect();

    if (scrollerRect.height > 0) {
      const currentScrollTop = scroller.scrollTop;
      const elementTopRelativeToScroller = targetRect.top - scrollerRect.top + currentScrollTop;
      let targetScrollTop = elementTopRelativeToScroller;

      if (alignCenter) {
        targetScrollTop = Math.max(0, elementTopRelativeToScroller - (scroller.clientHeight / 2) + (targetRect.height / 2));
      } else {
        targetScrollTop = Math.max(0, elementTopRelativeToScroller - 40);
      }

      scroller.scrollTo({
        top: targetScrollTop,
        behavior: 'smooth'
      });
    } else {
      elToScroll.scrollIntoView({ behavior: 'smooth', block: alignCenter ? 'center' : 'nearest' });
    }

    if (highlightPulse && targetBlock) {
      targetBlock.classList.remove('nav-highlight-pulse');
      void targetBlock.offsetWidth; // trigger reflow
      targetBlock.classList.add('nav-highlight-pulse');
    }
  }

  scrollToCursor() {
    if (this.isSelecting) return;
    this.scrollToSelection(false, false);
  }

  attachBlockEvents() {
    // 1. Nucleotide base drag and click selection
    this.container.querySelectorAll('.base-char').forEach(el => {
      el.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        const pos = parseInt(el.dataset.pos, 10);
        this.isSelecting = true;
        this.isAASelecting = false;
        this.selectAnchor = pos;
        this.cursorPos = pos;
        state.setSelection(pos, pos);
      });

      el.addEventListener('mouseenter', () => {
        if (!this.isSelecting) return;
        const pos = parseInt(el.dataset.pos, 10);
        const anchor = this.isAASelecting ? this.selectAnchorCodonStart : this.selectAnchor;
        const s = Math.min(anchor, pos);
        const end = Math.max(anchor, pos);
        state.setSelection(s, end);
      });
    });

    // 2. Amino acid click and drag ("running over") selection
    // Clicking single amino acid selects its 3 underlying DNA codon bases
    // Dragging across amino acids smoothly selects the spanned codons & DNA bases
    this.container.querySelectorAll('.aa-char').forEach(el => {
      el.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        const cStart = parseInt(el.dataset.codonStart, 10);
        const cEnd = parseInt(el.dataset.codonEnd, 10);
        if (!cStart || !cEnd) return;

        this.isSelecting = true;
        this.isAASelecting = true;
        this.selectAnchorCodonStart = cStart;
        this.selectAnchorCodonEnd = cEnd;
        this.selectAnchor = cStart;
        this.cursorPos = cStart;

        // Select the 3 constituent DNA bases of this codon
        state.setSelection(cStart, cEnd);
      });

      el.addEventListener('mouseenter', () => {
        if (!this.isSelecting) return;
        const cStart = parseInt(el.dataset.codonStart, 10);
        const cEnd = parseInt(el.dataset.codonEnd, 10);
        if (!cStart || !cEnd) return;

        let s, end;
        if (this.isAASelecting) {
          s = Math.min(this.selectAnchorCodonStart, cStart);
          end = Math.max(this.selectAnchorCodonEnd, cEnd);
        } else {
          s = Math.min(this.selectAnchor, cStart);
          end = Math.max(this.selectAnchor, cEnd);
        }
        state.setSelection(s, end);
      });
    });

    // 3. Feature ribbon click
    this.container.querySelectorAll('.feature-ribbon').forEach(el => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = el.dataset.id;
        state.selectFeature(id);
      });
    });

    // 4. Restriction enzyme badge click -> inspect recognition bases & sticky/blunt cut site
    this.container.querySelectorAll('.enzyme-badge').forEach(el => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = parseInt(el.dataset.siteIdx, 10);
        const key = el.dataset.enzymeKey;
        const site = this.currentSites[idx];
        if (!site) return;

        if (this.activeEnzymeKey === key) {
          this.clearActiveEnzyme();
        } else {
          this.selectEnzymeSite(site, key);
        }
      });
    });
  }

  selectEnzymeSite(site, key) {
    const plasmid = state.plasmid;
    const details = getCutDetails(site, plasmid.sequence, plasmid.isCircular);
    if (!details) return;
    this.activeEnzymeKey = key || this.getEnzymeSiteKey(site);
    this.activeCutDetails = details;
    this.applyEnzymeCutVisuals();
  }

  clearActiveEnzyme() {
    this.activeEnzymeKey = null;
    this.activeCutDetails = null;
    this.applyEnzymeCutVisuals();
  }

  /**
   * Highlight the clicked restriction enzyme's recognition site DNA bases on both strands,
   * render forward/reverse cleavage markers & sticky overhang bridge directly on the sequence,
   * and display the interactive Cut Inspector card.
   */
  applyEnzymeCutVisuals() {
    const cutClasses = [
      'enzyme-site-base',
      'enzyme-site-start',
      'enzyme-site-end',
      'enzyme-overhang-fwd',
      'enzyme-overhang-rev',
      'enzyme-overhang-outside',
      'enzyme-cut-after-fwd',
      'enzyme-cut-before-fwd',
      'enzyme-cut-after-rev',
      'enzyme-cut-before-rev',
      'enzyme-blunt-cut'
    ];
    this.container.querySelectorAll('.base-char').forEach(el => el.classList.remove(...cutClasses));
    this.container.querySelectorAll('.enzyme-badge.active').forEach(el => el.classList.remove('active'));

    const card = this.container.querySelector('#enzyme-cut-card');
    const details = this.activeCutDetails;
    if (!details) {
      if (card) {
        card.style.display = 'none';
        card.innerHTML = '';
      }
      return;
    }

    // Highlight active enzyme badge
    const activeBadge = this.container.querySelector(`.enzyme-badge[data-enzyme-key="${CSS.escape(this.activeEnzymeKey)}"]`);
    if (activeBadge) activeBadge.classList.add('active');

    const sitePosSet = new Set(details.sitePositions);

    // 1. Highlight every DNA base that makes up the enzyme's recognition site on BOTH strands
    details.sitePositions.forEach((pos, idx) => {
      const fwdEl = this.container.querySelector(`.bases-row[data-strand="fwd"] .base-char[data-pos="${pos}"]`);
      const revEl = this.container.querySelector(`.bases-row[data-strand="rev"] .base-char[data-pos="${pos}"]`);
      for (const el of [fwdEl, revEl]) {
        if (!el) continue;
        el.classList.add('enzyme-site-base');
        if (idx === 0) el.classList.add('enzyme-site-start');
        if (idx === details.sitePositions.length - 1) el.classList.add('enzyme-site-end');
      }
    });

    // 2. Highlight sticky-end overhang bases & horizontal stepped cleavage bridge between strands
    details.overhangPositions.forEach(pos => {
      const fwdEl = this.container.querySelector(`.bases-row[data-strand="fwd"] .base-char[data-pos="${pos}"]`);
      const revEl = this.container.querySelector(`.bases-row[data-strand="rev"] .base-char[data-pos="${pos}"]`);
      if (fwdEl) {
        fwdEl.classList.add('enzyme-overhang-fwd');
        if (!sitePosSet.has(pos)) fwdEl.classList.add('enzyme-overhang-outside');
      }
      if (revEl) {
        revEl.classList.add('enzyme-overhang-rev');
        if (!sitePosSet.has(pos)) revEl.classList.add('enzyme-overhang-outside');
      }
    });

    // 3. Place exact vertical cleavage cut lines & arrows on forward (▼) and reverse (▲) strands
    if (!details.cutOutOfBounds) {
      if (details.topCutAfter >= 1) {
        const fwdCut = this.container.querySelector(`.bases-row[data-strand="fwd"] .base-char[data-pos="${details.topCutAfter}"]`);
        if (fwdCut) {
          fwdCut.classList.add('enzyme-cut-after-fwd');
          if (details.isBlunt) fwdCut.classList.add('enzyme-blunt-cut');
        }
      } else if (details.topCutBefore >= 1) {
        const fwdCut = this.container.querySelector(`.bases-row[data-strand="fwd"] .base-char[data-pos="${details.topCutBefore}"]`);
        if (fwdCut) {
          fwdCut.classList.add('enzyme-cut-before-fwd');
          if (details.isBlunt) fwdCut.classList.add('enzyme-blunt-cut');
        }
      }

      if (details.bottomCutAfter >= 1) {
        const revCut = this.container.querySelector(`.bases-row[data-strand="rev"] .base-char[data-pos="${details.bottomCutAfter}"]`);
        if (revCut) {
          revCut.classList.add('enzyme-cut-after-rev');
          if (details.isBlunt) revCut.classList.add('enzyme-blunt-cut');
        }
      } else if (details.bottomCutBefore >= 1) {
        const revCut = this.container.querySelector(`.bases-row[data-strand="rev"] .base-char[data-pos="${details.bottomCutBefore}"]`);
        if (revCut) {
          revCut.classList.add('enzyme-cut-before-rev');
          if (details.isBlunt) revCut.classList.add('enzyme-blunt-cut');
        }
      }
    }

    // 4. Populate & show the interactive Cut Inspector card
    if (card) {
      this.renderEnzymeCutCard(card, details);
      card.style.display = 'block';
    }
  }

  renderEnzymeCutCard(card, d) {
    const endBadgeClass = d.isBlunt
      ? 'end-badge-blunt'
      : (d.overhang === "5'" ? 'end-badge-5prime' : 'end-badge-3prime');

    // Build intact dual-strand recognition + cleavage diagram with exact base styling
    const win = d.window;
    const renderDiagramStrand = (strand) => {
      const cutIdx = strand === 'top' ? win.topCutIdx : win.bottomCutIdx;
      const arrow = strand === 'top' ? '▼' : '▲';
      let cells = '';
      for (let i = 0; i <= win.bases.length; i++) {
        if (i === cutIdx) {
          cells += `<span class="cut-arrow-inline cut-arrow-${strand}" title="${strand === 'top' ? 'Forward' : 'Reverse'} strand cut">${arrow}</span>`;
        }
        if (i < win.bases.length) {
          const b = win.bases[i];
          const ch = strand === 'top' ? b.top : b.bottom;
          const cls = [
            'diag-base',
            b.inSite ? 'diag-site' : 'diag-flank',
            b.inOverhang ? 'diag-overhang' : ''
          ].filter(Boolean).join(' ');
          cells += `<span class="${cls}">${ch}</span>`;
        }
      }
      return cells;
    };

    // Build cleaved Left & Right fragment end visualization
    const padSpaces = (n) => '&nbsp;'.repeat(Math.max(0, n));
    let leftTopHtml = '', leftBotHtml = '', rightTopHtml = '', rightBotHtml = '';
    if (d.isBlunt) {
      leftTopHtml = `5'-…<span class="cleaved-duplex">${win.leftEndTop}</span>-3'`;
      leftBotHtml = `3'-…<span class="cleaved-duplex">${win.leftEndBottom}</span>-5'`;
      rightTopHtml = `5'-<span class="cleaved-duplex">${win.rightEndTop}</span>…-3'`;
      rightBotHtml = `3'-<span class="cleaved-duplex">${win.rightEndBottom}</span>…-5'`;
    } else if (d.overhang === "5'") {
      // Top cuts earlier than bottom: left bottom protrudes, right top protrudes
      const ohLen = d.overhangLength;
      const leftDuplexLen = Math.max(0, win.leftEndTop.length);
      const leftBotDuplex = win.leftEndBottom.slice(0, leftDuplexLen);
      const leftBotOh = win.leftEndBottom.slice(leftDuplexLen);
      const rightTopOh = win.rightEndTop.slice(0, ohLen);
      const rightTopDuplex = win.rightEndTop.slice(ohLen);
      leftTopHtml = `5'-…<span class="cleaved-duplex">${win.leftEndTop}</span>${padSpaces(ohLen)}&nbsp;&nbsp;&nbsp;`;
      leftBotHtml = `3'-…<span class="cleaved-duplex">${leftBotDuplex}</span><span class="cleaved-overhang-5">${leftBotOh}</span>-5'`;
      rightTopHtml = `5'-<span class="cleaved-overhang-5">${rightTopOh}</span><span class="cleaved-duplex">${rightTopDuplex}</span>…-3'`;
      rightBotHtml = `&nbsp;&nbsp;&nbsp;${padSpaces(ohLen)}<span class="cleaved-duplex">${win.rightEndBottom}</span>…-5'`;
    } else {
      // 3' overhang: top cuts later than bottom: left top protrudes, right bottom protrudes
      const ohLen = d.overhangLength;
      const leftDuplexLen = Math.max(0, win.leftEndBottom.length);
      const leftTopDuplex = win.leftEndTop.slice(0, leftDuplexLen);
      const leftTopOh = win.leftEndTop.slice(leftDuplexLen);
      const rightBotOh = win.rightEndBottom.slice(0, ohLen);
      const rightBotDuplex = win.rightEndBottom.slice(ohLen);
      leftTopHtml = `5'-…<span class="cleaved-duplex">${leftTopDuplex}</span><span class="cleaved-overhang-3">${leftTopOh}</span>-3'`;
      leftBotHtml = `3'-…<span class="cleaved-duplex">${win.leftEndBottom}</span>${padSpaces(ohLen)}&nbsp;&nbsp;&nbsp;`;
      rightTopHtml = `&nbsp;&nbsp;&nbsp;${padSpaces(ohLen)}<span class="cleaved-duplex">${win.rightEndTop}</span>…-3'`;
      rightBotHtml = `3'-<span class="cleaved-overhang-3">${rightBotOh}</span><span class="cleaved-duplex">${rightBotDuplex}</span>…-5'`;
    }

    const overhangText = d.isBlunt
      ? 'None (Blunt — flush cut)'
      : `5'-${d.overhangSeqTop}-3' (${d.overhangLength} nt ${d.overhang} overhang)`;

    const cutCoordsText = d.cutOutOfBounds
      ? 'Cleavage falls outside linear ends'
      : `Top after bp ${d.topCutAfter} • Bottom after bp ${d.bottomCutAfter}`;

    card.innerHTML = `
      <div class="enzyme-cut-card-header">
        <div class="enzyme-cut-title-group">
          <span class="enzyme-cut-name">${d.enzyme}</span>
          <span class="enzyme-end-badge ${endBadgeClass}">${d.overhangLabel}</span>
        </div>
        <button type="button" class="enzyme-cut-close" id="btn-close-enzyme-card" title="Close (Esc)">×</button>
      </div>

      <div class="enzyme-cut-section">
        <div class="enzyme-cut-section-label">Recognition Site &amp; Cleavage Pattern (${d.siteStart}..${d.siteEnd} bp)</div>
        <div class="enzyme-cut-diagram">
          <div class="diag-row"><span class="diag-end">5'</span> ${renderDiagramStrand('top')} <span class="diag-end">3'</span></div>
          <div class="diag-row"><span class="diag-end">3'</span> ${renderDiagramStrand('bottom')} <span class="diag-end">5'</span></div>
        </div>
        <div class="enzyme-cut-legend">
          <span><i class="legend-swatch swatch-site"></i> Recognition bases (${d.matchedSeq})</span>
          ${d.isSticky ? `<span><i class="legend-swatch swatch-oh"></i> Sticky overhang</span>` : ''}
          <span><i class="legend-swatch swatch-cut"></i> Cut site</span>
        </div>
      </div>

      <div class="enzyme-cut-section">
        <div class="enzyme-cut-section-label">Resulting ${d.isBlunt ? 'Blunt Ends' : `${d.overhang} Sticky Ends`} After Digestion</div>
        <div class="enzyme-cleaved-preview">
          <div class="cleaved-frag">
            <div class="cleaved-frag-label">Left End</div>
            <div class="cleaved-strand">${leftTopHtml}</div>
            <div class="cleaved-strand">${leftBotHtml}</div>
          </div>
          <div class="cleaved-divider">${d.isBlunt ? '│' : '✂'}</div>
          <div class="cleaved-frag">
            <div class="cleaved-frag-label">Right End</div>
            <div class="cleaved-strand">${rightTopHtml}</div>
            <div class="cleaved-strand">${rightBotHtml}</div>
          </div>
        </div>
      </div>

      <div class="enzyme-cut-meta">
        <div><strong>Pattern:</strong> <code>${d.recognitionSite}</code> (${d.strand === 1 ? 'Fwd +' : 'Rev −'})</div>
        <div><strong>Overhang:</strong> <code>${overhangText}</code></div>
        <div><strong>Cleavage:</strong> ${cutCoordsText}</div>
        <div><strong>Class:</strong> ${d.type} • <strong>Methylation:</strong> ${d.methylation}</div>
      </div>

      <div class="enzyme-cut-actions">
        <button type="button" class="btn-enzyme-select-site" id="btn-select-enzyme-site">Select Recognition Site (${d.siteStart}..${d.siteEnd})</button>
      </div>
    `;

    card.querySelector('#btn-close-enzyme-card')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.clearActiveEnzyme();
    });

    card.querySelector('#btn-select-enzyme-site')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cursorPos = d.siteStart;
      state.setSelection(d.siteStart, d.siteEnd);
    });
  }

  attachGlobalKeyboard() {
    window.addEventListener('keydown', (e) => {
      // Only process when not in input/textarea/modal
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;

      const len = state.plasmid.sequence.length;
      if (!len) return;

      // Escape: Dismiss active restriction enzyme cut inspector
      if (e.key === 'Escape' && this.activeEnzymeKey) {
        this.clearActiveEnzyme();
        e.preventDefault();
        return;
      }

      // Down Arrow: Move down 1 block row (+60 bases)
      if (e.key === 'ArrowDown') {
        this.cursorPos = Math.min(len, this.cursorPos + this.lineLength);
        state.setSelection(this.cursorPos, this.cursorPos);
        this.updateSelectionVisuals();
        e.preventDefault();
      }
      // Up Arrow: Move up 1 block row (-60 bases)
      else if (e.key === 'ArrowUp') {
        this.cursorPos = Math.max(1, this.cursorPos - this.lineLength);
        state.setSelection(this.cursorPos, this.cursorPos);
        this.updateSelectionVisuals();
        e.preventDefault();
      }
      // Page Down: Move down 6 block rows (+360 bases)
      else if (e.key === 'PageDown') {
        this.cursorPos = Math.min(len, this.cursorPos + this.lineLength * 6);
        state.setSelection(this.cursorPos, this.cursorPos);
        this.updateSelectionVisuals();
        e.preventDefault();
      }
      // Page Up: Move up 6 block rows (-360 bases)
      else if (e.key === 'PageUp') {
        this.cursorPos = Math.max(1, this.cursorPos - this.lineLength * 6);
        state.setSelection(this.cursorPos, this.cursorPos);
        this.updateSelectionVisuals();
        e.preventDefault();
      }
      // Home: Jump to base 1
      else if (e.key === 'Home') {
        this.cursorPos = 1;
        state.setSelection(1, 1);
        this.updateSelectionVisuals();
        e.preventDefault();
      }
      // End: Jump to last base
      else if (e.key === 'End') {
        this.cursorPos = len;
        state.setSelection(len, len);
        this.updateSelectionVisuals();
        e.preventDefault();
      }
      // Right Arrow: Next base
      else if (e.key === 'ArrowRight') {
        this.cursorPos = Math.min(len, this.cursorPos + 1);
        state.setSelection(this.cursorPos, this.cursorPos);
        this.updateSelectionVisuals();
        e.preventDefault();
      }
      // Left Arrow: Previous base
      else if (e.key === 'ArrowLeft') {
        this.cursorPos = Math.max(1, this.cursorPos - 1);
        state.setSelection(this.cursorPos, this.cursorPos);
        this.updateSelectionVisuals();
        e.preventDefault();
      }
      // Backspace: Delete base or selection
      else if (e.key === 'Backspace') {
        if (state.selection.start && state.selection.end && state.selection.start !== state.selection.end) {
          this.deleteSelectedRange();
        } else {
          this.deleteBaseAt(this.cursorPos);
        }
        e.preventDefault();
      }
      // Character typing: Insert nucleotide
      else if (/^[acgtnryswkmbdhv]$/i.test(e.key) && !e.ctrlKey && !e.metaKey) {
        this.insertNucleotide(e.key.toUpperCase());
        e.preventDefault();
      }
    });
  }

  deleteBaseAt(pos) {
    const seq = state.plasmid.sequence;
    if (pos < 1 || pos > seq.length) return;
    const newSeq = seq.substring(0, pos - 1) + seq.substring(pos);
    state.setSequence(newSeq, 'Delete Nucleotide');
    this.cursorPos = Math.max(1, pos - 1);
    state.setSelection(this.cursorPos, this.cursorPos);
  }

  deleteSelectedRange() {
    const sel = state.selection;
    const seq = state.plasmid.sequence;
    if (!sel.start || !sel.end) return;

    let newSeq = '';
    if (sel.start <= sel.end) {
      newSeq = seq.substring(0, sel.start - 1) + seq.substring(sel.end);
    } else {
      // Origin wrap
      newSeq = seq.substring(sel.end, sel.start - 1);
    }
    state.setSequence(newSeq, 'Delete Selected Region');
    this.cursorPos = sel.start;
    state.clearSelection();
  }

  insertNucleotide(char) {
    const seq = state.plasmid.sequence;
    const pos = this.cursorPos;
    const newSeq = seq.substring(0, pos - 1) + char + seq.substring(pos - 1);
    state.setSequence(newSeq, `Insert Base ${char}`);
    this.cursorPos = pos + 1;
    state.setSelection(this.cursorPos, this.cursorPos);
  }
}
