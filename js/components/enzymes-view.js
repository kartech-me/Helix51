/**
 * Helix51 Restriction Enzymes View Component
 * Searchable, filterable enzyme table, recognition sites inspector,
 * multi-enzyme digestion simulator, and fragment breakdown table.
 */

import { state } from '../state/plasmid-state.js';
import { RESTRICTION_ENZYMES, findRestrictionSites, groupSitesByEnzyme, simulateDigest } from '../bio/restriction-enzymes.js';

export class EnzymesView {
  constructor(containerElement, onSimulateGelCallback) {
    this.container = containerElement;
    this.onSimulateGel = onSimulateGelCallback;
    this.searchQuery = '';
    this.filterType = 'unique'; // 'all', 'unique', '2-cutters', 'non-cutters', '6-plus', 'blunt', 'sticky', 'type-iis'
    this.selectedDigestEnzymes = new Set();

    this.init();
  }

  init() {
    this.render();
    state.subscribe('plasmid:change', () => this.render());
  }

  render() {
    const plasmid = state.plasmid;
    const seq = plasmid.sequence;
    const isCircular = plasmid.isCircular;

    const allSites = findRestrictionSites(seq, isCircular, RESTRICTION_ENZYMES);
    const grouped = groupSitesByEnzyme(allSites, RESTRICTION_ENZYMES);

    // Compute category counts
    const singleCount = grouped.filter(g => g.count === 1).length;
    const doubleCount = grouped.filter(g => g.count === 2).length;
    const tripleCount = grouped.filter(g => g.count === 3).length;
    const multiCount = grouped.filter(g => g.count >= 4).length;
    const nonCount = grouped.filter(g => g.count === 0).length;

    // Apply filters
    const filtered = grouped.filter(item => {
      // Search text filter
      if (this.searchQuery) {
        const q = this.searchQuery.toLowerCase();
        const matchesName = item.enzyme.name.toLowerCase().includes(q);
        const matchesSite = item.enzyme.site.toLowerCase().includes(q);
        if (!matchesName && !matchesSite) return false;
      }

      // Category filter
      switch (this.filterType) {
        case 'unique':
        case '1-cutter':
          return item.count === 1;
        case '2-cutters':
          return item.count === 2;
        case '3-cutters':
          return item.count === 3;
        case 'multi-cutters':
          return item.count >= 4;
        case 'non-cutters':
          return item.count === 0;
        case '4-cutters':
          return item.enzyme.site.length === 4;
        case '6-cutters':
          return item.enzyme.site.length === 6;
        case '8-cutters':
          return item.enzyme.site.length === 8;
        case 'blunt':
          return item.enzyme.overhang === 'blunt';
        case 'sticky-5':
          return item.enzyme.overhang === "5'";
        case 'sticky-3':
          return item.enzyme.overhang === "3'";
        case 'sticky':
          return item.enzyme.overhang !== 'blunt';
        case 'type-iis':
          return item.enzyme.type.includes('Type IIS');
        case 'all':
        default:
          return true;
      }
    });

    let html = `<div class="enzymes-panel">
      <div class="panel-header-toolbar">
        <div class="search-box">
          <input type="text" id="enzyme-search-input" placeholder="Search enzyme or site (e.g. EcoRI, GAATTC)..." value="${this.escapeHtml(this.searchQuery)}" />
        </div>
        <div class="filter-pills">
          <button class="pill-btn ${this.filterType === 'unique' ? 'active' : ''}" data-filter="unique">Single Cutters (${singleCount})</button>
          <button class="pill-btn ${this.filterType === '2-cutters' ? 'active' : ''}" data-filter="2-cutters">Double Cutters (${doubleCount})</button>
          <button class="pill-btn ${this.filterType === '3-cutters' ? 'active' : ''}" data-filter="3-cutters">Triple Cutters (${tripleCount})</button>
          <button class="pill-btn ${this.filterType === 'multi-cutters' ? 'active' : ''}" data-filter="multi-cutters">Multi-Cutters 4+ (${multiCount})</button>
          <button class="pill-btn ${this.filterType === 'non-cutters' ? 'active' : ''}" data-filter="non-cutters">Non-Cutters (${nonCount})</button>
          <span class="filter-separator">|</span>
          <button class="pill-btn ${this.filterType === '4-cutters' ? 'active' : ''}" data-filter="4-cutters">4-bp Cutters</button>
          <button class="pill-btn ${this.filterType === '6-cutters' ? 'active' : ''}" data-filter="6-cutters">6-bp Cutters</button>
          <button class="pill-btn ${this.filterType === '8-cutters' ? 'active' : ''}" data-filter="8-cutters">8-bp Cutters (Rare)</button>
          <button class="pill-btn ${this.filterType === 'blunt' ? 'active' : ''}" data-filter="blunt">Blunt</button>
          <button class="pill-btn ${this.filterType === 'sticky-5' ? 'active' : ''}" data-filter="sticky-5">5' Overhangs</button>
          <button class="pill-btn ${this.filterType === 'sticky-3' ? 'active' : ''}" data-filter="sticky-3">3' Overhangs</button>
          <button class="pill-btn ${this.filterType === 'type-iis' ? 'active' : ''}" data-filter="type-iis">Type IIS</button>
          <button class="pill-btn ${this.filterType === 'all' ? 'active' : ''}" data-filter="all">All (${grouped.length})</button>
        </div>
        <div class="digest-actions">
          <button id="run-digest-btn" class="btn btn-primary" ${this.selectedDigestEnzymes.size === 0 ? 'disabled' : ''}>
            Simulate Digest (${this.selectedDigestEnzymes.size} selected)
          </button>
        </div>
      </div>

      <div class="table-container">
        <table class="data-table enzyme-table">
          <thead>
            <tr>
              <th width="40"><input type="checkbox" id="select-all-enzymes" title="Select for digest" /></th>
              <th>Enzyme</th>
              <th>Recognition Site</th>
              <th>Cut Count</th>
              <th>Overhang</th>
              <th>Cleavage Positions (bp)</th>
              <th>Type / Methylation</th>
            </tr>
          </thead>
          <tbody>`;

    if (filtered.length === 0) {
      html += `<tr><td colspan="7" class="empty-cell">No enzymes match the selected filter.</td></tr>`;
    } else {
      filtered.forEach(item => {
        const e = item.enzyme;
        const isChecked = this.selectedDigestEnzymes.has(e.name);
        let countBadgeClass = 'badge-muted';
        if (item.count === 1) countBadgeClass = 'badge-crimson';
        else if (item.count === 2) countBadgeClass = 'badge-purple';
        else if (item.count === 3) countBadgeClass = 'badge-blue';
        else if (item.count >= 4) countBadgeClass = 'badge-teal';

        html += `<tr class="${isChecked ? 'row-selected' : ''}">
          <td><input type="checkbox" class="enzyme-check" data-name="${e.name}" ${isChecked ? 'checked' : ''} /></td>
          <td class="font-bold font-mono">${e.name}</td>
          <td class="font-mono">${e.site}</td>
          <td><span class="badge ${countBadgeClass}">${item.count}</span></td>
          <td><span class="overhang-tag ${e.overhang === 'blunt' ? 'blunt' : 'sticky'}">${e.overhang}</span></td>
          <td class="cut-positions-cell">`;

        if (item.sites.length > 0) {
          item.sites.forEach(s => {
            html += `<button class="cut-pos-link" data-pos="${s.cutPosition}">${s.cutPosition}</button> `;
          });
        } else {
          html += `<span class="text-muted">None</span>`;
        }

        html += `</td>
          <td class="text-secondary">${e.type} ${e.methylation !== 'No' ? '• ' + e.methylation : ''}</td>
        </tr>`;
      });
    }

    html += `</tbody>
        </table>
      </div>

      <div id="digest-results-panel" class="digest-results-section" style="${this.selectedDigestEnzymes.size > 0 ? '' : 'display:none;'}">
        <!-- Rendered dynamically on digest run -->
      </div>
    </div>`;

    this.container.innerHTML = html;
    this.attachEvents();
    if (this.selectedDigestEnzymes.size > 0) {
      this.renderDigestResults();
    }
  }

  attachEvents() {
    // Search input
    const searchInput = this.container.querySelector('#enzyme-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.searchQuery = e.target.value;
        this.render();
      });
    }

    // Filter pills
    this.container.querySelectorAll('.filter-pills .pill-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.filterType = btn.dataset.filter;
        this.render();
      });
    });

    // Checkboxes for digest
    this.container.querySelectorAll('.enzyme-check').forEach(cb => {
      cb.addEventListener('change', (e) => {
        const name = e.target.dataset.name;
        if (e.target.checked) {
          this.selectedDigestEnzymes.add(name);
        } else {
          this.selectedDigestEnzymes.delete(name);
        }
        this.renderDigestResults();
        // Update button text and state
        const digestBtn = this.container.querySelector('#run-digest-btn');
        if (digestBtn) {
          digestBtn.textContent = `Simulate Digest (${this.selectedDigestEnzymes.size} selected)`;
          digestBtn.disabled = this.selectedDigestEnzymes.size === 0;
        }
      });
    });

    // Cut position click: jump to coordinate
    this.container.querySelectorAll('.cut-pos-link').forEach(btn => {
      btn.addEventListener('click', () => {
        const pos = parseInt(btn.dataset.pos, 10);
        state.setSelection(pos, pos + 5);
      });
    });

    // Run Digest button
    const digestBtn = this.container.querySelector('#run-digest-btn');
    if (digestBtn) {
      digestBtn.addEventListener('click', () => {
        this.renderDigestResults();
      });
    }
  }

  renderDigestResults() {
    const resPanel = this.container.querySelector('#digest-results-panel');
    if (!resPanel) return;

    if (this.selectedDigestEnzymes.size === 0) {
      resPanel.style.display = 'none';
      return;
    }

    resPanel.style.display = 'block';
    const enzymes = Array.from(this.selectedDigestEnzymes);
    const plasmid = state.plasmid;
    const fragments = simulateDigest(plasmid.sequence, enzymes, plasmid.isCircular);

    let html = `<h3>Digest Fragments Breakdown: ${enzymes.join(' + ')}</h3>
      <div class="digest-summary-bar">
        <span>Total Fragments: <strong>${fragments.length}</strong></span>
        <span>Total Size: <strong>${fragments.reduce((sum, f) => sum + f.size, 0).toLocaleString()} bp</strong></span>
        <button id="view-in-gel-btn" class="btn btn-secondary">Simulate on Agarose Gel →</button>
      </div>
      <table class="data-table fragment-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Size (bp)</th>
            <th>Range</th>
            <th>Left End</th>
            <th>Right End</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>`;

    fragments.forEach((f, i) => {
      html += `<tr>
        <td>${i + 1}</td>
        <td class="font-bold">${f.size.toLocaleString()} bp</td>
        <td>${f.start} .. ${f.end}</td>
        <td><span class="badge badge-blue">${f.leftCutBy}</span></td>
        <td><span class="badge badge-blue">${f.rightCutBy}</span></td>
        <td><button class="btn btn-small view-frag-btn" data-start="${f.start}" data-end="${f.end}">Select</button></td>
      </tr>`;
    });

    html += `</tbody></table>`;
    resPanel.innerHTML = html;

    // View on Gel button
    const gelBtn = resPanel.querySelector('#view-in-gel-btn');
    if (gelBtn && this.onSimulateGel) {
      gelBtn.addEventListener('click', () => {
        this.onSimulateGel(enzymes, fragments);
      });
    }

    // Select fragment button
    resPanel.querySelectorAll('.view-frag-btn').forEach(b => {
      b.addEventListener('click', () => {
        const start = parseInt(b.dataset.start, 10);
        const end = parseInt(b.dataset.end, 10);
        state.setSelection(start, end);
      });
    });
  }

  escapeHtml(str) {
    return (str || '').replace(/[&<>"']/g, m => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
  }
}
