/**
 * Helix51 Feature Annotations Manager Component
 * Feature table, Add/Edit dialogs, color customizer, and Auto-Annotator.
 */

import { state } from '../state/plasmid-state.js';
import { getFeatureLength, cleanDnaSequence, reverseComplement } from '../bio/dna-utils.js';
import { FEATURE_TYPE_COLORS } from '../bio/genbank-parser.js';

// Common biological feature library for auto-annotation
export const COMMON_FEATURES_DB = [
  { name: 'AmpR', type: 'CDS', seq: 'ATGAATTCGTTCAACATTT', color: '#ccffcc', strand: -1 },
  { name: 'ori (pMB1/ColE1)', type: 'rep_origin', seq: 'TTTCCATAGGCTCCGCCCCCCTGACGAGCA', color: '#ffff00', strand: -1 },
  { name: 'lacZα', type: 'CDS', seq: 'ATGACCATGATTACGCCAAGCTTG', color: '#993366', strand: -1 },
  { name: 'lac promoter', type: 'promoter', seq: 'TTTACACTTTATGCTTCCGGCTCGTATGTTGTGTG', color: '#ffffff', strand: -1 },
  { name: 'lac operator', type: 'protein_bind', seq: 'AATTGTGAGCGGATAACAATT', color: '#31849b', strand: 1 },
  { name: 'CAP binding site', type: 'protein_bind', seq: 'TGTGATCTCGGCTCTC', color: '#31849b', strand: 1 },
  { name: 'M13 forward primer site', type: 'primer_bind', seq: 'TGTAAAACGACGGCCAGT', color: '#a020f0', strand: 1 },
  { name: 'M13 reverse primer site', type: 'primer_bind', seq: 'CAGGAAACAGCTATGAC', color: '#a020f0', strand: -1 },
  { name: 'T7 promoter', type: 'promoter', seq: 'TAATACGACTCACTATAGGG', color: '#b8e986', strand: 1 },
  { name: 'T3 promoter', type: 'promoter', seq: 'AATTAACCCTCACTAAAGGG', color: '#b8e986', strand: 1 },
  { name: 'SP6 promoter', type: 'promoter', seq: 'ATTTAGGTGACACTATAGAA', color: '#b8e986', strand: 1 },
  { name: 'CMV promoter', type: 'promoter', seq: 'CGTTACATAACTTACGGTAAATGGCCCGCC', color: '#b8e986', strand: 1 },
  { name: 'SV40 polyA', type: 'polyA_signal', seq: 'AATAAACAAGTTAACAACAACAATTGCAT', color: '#e67e22', strand: 1 },
  { name: '6xHis tag', type: 'CDS', seq: 'CATCATCACCATCACCAC', color: '#bd10e0', strand: 1 },
  { name: 'FLAG tag', type: 'CDS', seq: 'GATTACAAGGATGACGACGATAAG', color: '#bd10e0', strand: 1 },
  { name: 'EGFP (enhanced green fluorescent protein)', type: 'CDS', seq: 'ATGGTGAGCAAGGGCGAGGAGCTG', color: '#50e3c2', strand: 1 }
];

export class FeaturesView {
  constructor(containerElement, onOpenFeatureModalCallback) {
    this.container = containerElement;
    this.onOpenModal = onOpenFeatureModalCallback;
    this.searchQuery = '';
    this.filterType = 'all';

    this.init();
  }

  init() {
    this.render();
    state.subscribe('plasmid:change', () => this.render());
    state.subscribe('selection:change', () => this.highlightSelectedRow());
  }

  render() {
    const plasmid = state.plasmid;
    const len = plasmid.sequence.length;
    const features = plasmid.features || [];

    const filtered = features.filter(f => {
      if (this.searchQuery) {
        const q = this.searchQuery.toLowerCase();
        const matchesName = f.name.toLowerCase().includes(q);
        const matchesType = f.type.toLowerCase().includes(q);
        const matchesNotes = (f.notes || '').toLowerCase().includes(q);
        if (!matchesName && !matchesType && !matchesNotes) return false;
      }
      if (this.filterType !== 'all') {
        if (f.type !== this.filterType) return false;
      }
      return true;
    });

    let html = `<div class="features-panel">
      <div class="panel-header-toolbar">
        <div class="search-box">
          <input type="text" id="feature-search-input" placeholder="Search features..." value="${this.escapeHtml(this.searchQuery)}" />
        </div>
        <div class="filter-controls">
          <select id="feature-type-select">
            <option value="all" ${this.filterType === 'all' ? 'selected' : ''}>All Types (${features.length})</option>
            <option value="CDS" ${this.filterType === 'CDS' ? 'selected' : ''}>CDS</option>
            <option value="promoter" ${this.filterType === 'promoter' ? 'selected' : ''}>Promoter</option>
            <option value="terminator" ${this.filterType === 'terminator' ? 'selected' : ''}>Terminator</option>
            <option value="rep_origin" ${this.filterType === 'rep_origin' ? 'selected' : ''}>Origin of Replication</option>
            <option value="primer_bind" ${this.filterType === 'primer_bind' ? 'selected' : ''}>Primer Binding Site</option>
            <option value="misc_feature" ${this.filterType === 'misc_feature' ? 'selected' : ''}>Misc Feature</option>
          </select>
        </div>
        <div class="action-buttons">
          <button id="add-feature-btn" class="btn btn-primary">+ Add Feature</button>
          <button id="auto-annotate-btn" class="btn btn-secondary">⚡ Auto-Annotate</button>
        </div>
      </div>

      <div class="table-container">
        <table class="data-table feature-table">
          <thead>
            <tr>
              <th width="32">Color</th>
              <th>Name</th>
              <th>Type</th>
              <th>Range (bp)</th>
              <th>Length</th>
              <th>Strand</th>
              <th>Notes / Qualifiers</th>
              <th width="120">Actions</th>
            </tr>
          </thead>
          <tbody>`;

    if (filtered.length === 0) {
      html += `<tr><td colspan="8" class="empty-cell">No features match the criteria.</td></tr>`;
    } else {
      filtered.forEach(f => {
        const isSelected = state.activeFeatureId === f.id;
        const featLen = getFeatureLength(f.start, f.end, len, plasmid.isCircular);
        const strandLabel = f.strand === 1 ? 'Forward (+)' : (f.strand === -1 ? 'Reverse (-)' : 'None (0)');

        html += `<tr class="feature-row ${isSelected ? 'row-selected' : ''}" data-id="${f.id}">
          <td><span class="color-swatch" style="background-color: ${f.color || '#4a90e2'};"></span></td>
          <td class="font-bold">${this.escapeHtml(f.name)}</td>
          <td><span class="badge" style="border-left: 3px solid ${f.color || '#4a90e2'};">${f.type}</span></td>
          <td class="font-mono">${f.start} .. ${f.end}</td>
          <td>${featLen.toLocaleString()} bp</td>
          <td><span class="strand-badge strand-${f.strand}">${strandLabel}</span></td>
          <td class="text-secondary">${this.escapeHtml(f.notes || '-')}</td>
          <td>
            <button class="btn btn-small btn-edit-feature" data-id="${f.id}">Edit</button>
            <button class="btn btn-small btn-delete-feature" data-id="${f.id}">✕</button>
          </td>
        </tr>`;
      });
    }

    html += `</tbody>
        </table>
      </div>
    </div>`;

    this.container.innerHTML = html;
    this.attachEvents();
  }

  attachEvents() {
    // Search input
    const searchInput = this.container.querySelector('#feature-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.searchQuery = e.target.value;
        this.render();
      });
    }

    // Type select
    const typeSelect = this.container.querySelector('#feature-type-select');
    if (typeSelect) {
      typeSelect.addEventListener('change', (e) => {
        this.filterType = e.target.value;
        this.render();
      });
    }

    // Add Feature button
    const addBtn = this.container.querySelector('#add-feature-btn');
    if (addBtn && this.onOpenModal) {
      addBtn.addEventListener('click', () => {
        const sel = state.selection;
        const initial = {
          name: 'New Feature',
          type: 'CDS',
          start: sel.start || 1,
          end: sel.end || Math.min(100, state.plasmid.sequence.length),
          strand: 1,
          color: FEATURE_TYPE_COLORS['CDS'] || '#4a90e2',
          notes: ''
        };
        this.onOpenModal(initial, false);
      });
    }

    // Auto-Annotate button
    const autoBtn = this.container.querySelector('#auto-annotate-btn');
    if (autoBtn) {
      autoBtn.addEventListener('click', () => {
        this.runAutoAnnotate();
      });
    }

    // Click row to select feature
    this.container.querySelectorAll('.feature-row').forEach(row => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        const id = row.dataset.id;
        state.selectFeature(id);
      });
    });

    // Edit feature button
    this.container.querySelectorAll('.btn-edit-feature').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.id;
        const f = state.plasmid.features.find(item => item.id === id);
        if (f && this.onOpenModal) {
          this.onOpenModal(f, true);
        }
      });
    });

    // Delete feature button
    this.container.querySelectorAll('.btn-delete-feature').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.id;
        if (confirm('Are you sure you want to delete this feature?')) {
          state.deleteFeature(id);
        }
      });
    });
  }

  highlightSelectedRow() {
    this.container.querySelectorAll('.feature-row').forEach(row => {
      if (row.dataset.id === state.activeFeatureId) {
        row.classList.add('row-selected');
      } else {
        row.classList.remove('row-selected');
      }
    });
  }

  runAutoAnnotate() {
    const seq = state.plasmid.sequence;
    let addedCount = 0;

    for (const item of COMMON_FEATURES_DB) {
      // Check forward match
      let idx = seq.indexOf(item.seq);
      if (idx !== -1) {
        const start = idx + 1;
        const end = idx + item.seq.length;
        // Avoid adding duplicate feature at same location
        const exists = state.plasmid.features.some(f => Math.abs(f.start - start) <= 5 && Math.abs(f.end - end) <= 5);
        if (!exists) {
          state.addFeature({
            name: item.name,
            type: item.type,
            start,
            end,
            strand: item.strand,
            color: item.color,
            notes: 'Auto-annotated by Helix51'
          });
          addedCount++;
        }
      }

      // Check reverse complement match
      const revSeq = reverseComplement(item.seq);
      let revIdx = seq.indexOf(revSeq);
      if (revIdx !== -1) {
        const start = revIdx + 1;
        const end = revIdx + revSeq.length;
        const exists = state.plasmid.features.some(f => Math.abs(f.start - start) <= 5 && Math.abs(f.end - end) <= 5);
        if (!exists) {
          state.addFeature({
            name: item.name,
            type: item.type,
            start,
            end,
            strand: -item.strand,
            color: item.color,
            notes: 'Auto-annotated by Helix51'
          });
          addedCount++;
        }
      }
    }

    alert(`Auto-annotation complete: ${addedCount} new feature(s) detected and added.`);
  }

  escapeHtml(str) {
    return (str || '').replace(/[&<>"']/g, m => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
  }
}
