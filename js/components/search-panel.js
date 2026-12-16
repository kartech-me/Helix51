/**
 * Helix51 Find & Replace Component
 * Search for DNA motifs, reverse complement targets, degenerate IUPAC codes,
 * and amino acid peptide sequences.
 */

import { state } from '../state/plasmid-state.js';
import { cleanDnaSequence, reverseComplement, iupacToRegex, GENETIC_CODE } from '../bio/dna-utils.js';

export class SearchPanel {
  constructor(containerElement) {
    this.container = containerElement;
    this.matches = [];
    this.currentMatchIndex = -1;
    this.searchMode = 'dna'; // 'dna', 'revcomp', 'protein'

    this.init();
  }

  init() {
    this.render();
  }

  render() {
    let html = `<div class="search-drawer-inner">
      <div class="search-controls-row">
        <div class="search-input-wrapper">
          <input type="text" id="find-query-input" placeholder="Find sequence motif (e.g. GAATTC, ATG, or IUPAC)..." />
        </div>
        <div class="search-mode-toggles">
          <button class="pill-btn ${this.searchMode === 'dna' ? 'active' : ''}" data-mode="dna">DNA (5'->3')</button>
          <button class="pill-btn ${this.searchMode === 'revcomp' ? 'active' : ''}" data-mode="revcomp">Rev-Comp</button>
          <button class="pill-btn ${this.searchMode === 'protein' ? 'active' : ''}" data-mode="protein">Amino Acid</button>
        </div>
        <div class="search-nav-buttons">
          <button id="find-prev-btn" class="btn btn-secondary">▲ Prev</button>
          <button id="find-next-btn" class="btn btn-primary">▼ Next</button>
          <span id="match-counter" class="match-counter-text">0 matches</span>
          <button id="close-search-btn" class="btn btn-icon">✕</button>
        </div>
      </div>

      <div class="replace-controls-row">
        <input type="text" id="replace-query-input" placeholder="Replace with DNA sequence..." />
        <button id="replace-one-btn" class="btn btn-secondary">Replace</button>
        <button id="replace-all-btn" class="btn btn-secondary">Replace All</button>
      </div>
    </div>`;

    this.container.innerHTML = html;
    this.attachEvents();
  }

  attachEvents() {
    const input = this.container.querySelector('#find-query-input');
    const prevBtn = this.container.querySelector('#find-prev-btn');
    const nextBtn = this.container.querySelector('#find-next-btn');
    const closeBtn = this.container.querySelector('#close-search-btn');
    const replaceBtn = this.container.querySelector('#replace-one-btn');
    const replaceAllBtn = this.container.querySelector('#replace-all-btn');

    // Mode buttons
    this.container.querySelectorAll('.search-mode-toggles .pill-btn').forEach(b => {
      b.addEventListener('click', () => {
        this.searchMode = b.dataset.mode;
        this.render();
        this.executeSearch(input.value);
      });
    });

    if (input) {
      input.addEventListener('input', (e) => {
        this.executeSearch(e.target.value);
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          if (e.shiftKey) this.gotoPrev();
          else this.gotoNext();
        }
      });
    }

    if (nextBtn) nextBtn.addEventListener('click', () => this.gotoNext());
    if (prevBtn) prevBtn.addEventListener('click', () => this.gotoPrev());
    if (closeBtn) closeBtn.addEventListener('click', () => {
      this.container.classList.remove('open');
      state.clearSelection();
    });

    if (replaceBtn) replaceBtn.addEventListener('click', () => this.replaceCurrent());
    if (replaceAllBtn) replaceAllBtn.addEventListener('click', () => this.replaceAll());
  }

  executeSearch(query) {
    const cleanQ = cleanDnaSequence(query);
    const seq = state.plasmid.sequence;
    const counter = this.container.querySelector('#match-counter');
    this.matches = [];
    this.currentMatchIndex = -1;

    if (!cleanQ || !seq) {
      if (counter) counter.textContent = '0 matches';
      return;
    }

    if (this.searchMode === 'dna') {
      const regex = iupacToRegex(cleanQ);
      let match;
      while ((match = regex.exec(seq)) !== null) {
        this.matches.push({
          start: match.index + 1,
          end: match.index + match[0].length,
          length: match[0].length
        });
        if (match.index === regex.lastIndex) regex.lastIndex++;
      }
    } else if (this.searchMode === 'revcomp') {
      const rc = reverseComplement(cleanQ);
      const regex = iupacToRegex(rc);
      let match;
      while ((match = regex.exec(seq)) !== null) {
        this.matches.push({
          start: match.index + 1,
          end: match.index + match[0].length,
          length: match[0].length
        });
        if (match.index === regex.lastIndex) regex.lastIndex++;
      }
    } else if (this.searchMode === 'protein') {
      // Find codons encoding amino acid query
      const aaQuery = query.trim().toUpperCase();
      // Scan 3 forward frames
      for (let frame = 0; frame < 3; frame++) {
        let frameProt = '';
        for (let i = frame; i + 2 < seq.length; i += 3) {
          const codon = seq.substring(i, i + 3);
          frameProt += GENETIC_CODE[codon] || 'X';
        }
        let pIdx = frameProt.indexOf(aaQuery);
        while (pIdx !== -1) {
          const startBp = frame + pIdx * 3 + 1;
          const endBp = startBp + aaQuery.length * 3 - 1;
          this.matches.push({ start: startBp, end: endBp, length: aaQuery.length * 3 });
          pIdx = frameProt.indexOf(aaQuery, pIdx + 1);
        }
      }
      this.matches.sort((a, b) => a.start - b.start);
    }

    if (counter) {
      counter.textContent = `${this.matches.length} match${this.matches.length === 1 ? '' : 'es'}`;
    }

    if (this.matches.length > 0) {
      this.currentMatchIndex = 0;
      this.highlightMatch(this.matches[0]);
    }
  }

  gotoNext() {
    if (this.matches.length === 0) return;
    this.currentMatchIndex = (this.currentMatchIndex + 1) % this.matches.length;
    this.highlightMatch(this.matches[this.currentMatchIndex]);
  }

  gotoPrev() {
    if (this.matches.length === 0) return;
    this.currentMatchIndex = (this.currentMatchIndex - 1 + this.matches.length) % this.matches.length;
    this.highlightMatch(this.matches[this.currentMatchIndex]);
  }

  highlightMatch(m) {
    state.setSelection(m.start, m.end);
    const counter = this.container.querySelector('#match-counter');
    if (counter) {
      counter.textContent = `${this.currentMatchIndex + 1} of ${this.matches.length}`;
    }
  }

  replaceCurrent() {
    if (this.currentMatchIndex === -1 || this.matches.length === 0) return;
    const repInput = this.container.querySelector('#replace-query-input');
    const replacement = cleanDnaSequence(repInput.value);
    const current = this.matches[this.currentMatchIndex];
    const seq = state.plasmid.sequence;

    const newSeq = seq.substring(0, current.start - 1) + replacement + seq.substring(current.end);
    state.setSequence(newSeq, 'Replace DNA Match');
    const findInput = this.container.querySelector('#find-query-input');
    this.executeSearch(findInput.value);
  }

  replaceAll() {
    const repInput = this.container.querySelector('#replace-query-input');
    const findInput = this.container.querySelector('#find-query-input');
    const target = cleanDnaSequence(findInput.value);
    const replacement = cleanDnaSequence(repInput.value);
    if (!target) return;

    const seq = state.plasmid.sequence;
    const newSeq = seq.split(target).join(replacement);
    state.setSequence(newSeq, 'Replace All DNA Matches');
    this.executeSearch(findInput.value);
  }
}
