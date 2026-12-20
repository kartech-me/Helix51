/**
 * Helix51 Central Application Orchestrator
 * Connects state, views, toolbar actions, import/export, and modal workflows.
 */

import { state } from './state/plasmid-state.js';
import { SAMPLE_PLASMIDS } from './bio/sample-library.js';
import { calculateGcContent, reverseComplement, getSubsequence, findOpenReadingFrames, translateDna, translateDnaThreeLetter } from './bio/dna-utils.js';
import { parseGenBank, exportGenBank, FEATURE_TYPE_COLORS } from './bio/genbank-parser.js';
import { parseFasta, exportFasta } from './bio/fasta-parser.js';
import { parseSnapGeneDna } from './bio/snapgene-parser.js';
import { EPITOPE_TAGS, PROTEASE_SITES, findPeptideTagsInSequence } from './bio/peptide-tags.js';

import { PlasmidMap } from './components/plasmid-map.js';
import { SequenceEditor } from './components/sequence-editor.js';
import { EnzymesView } from './components/enzymes-view.js';
import { FeaturesView } from './components/features-view.js';
import { PrimersView } from './components/primers-view.js';
import { CloningView } from './components/cloning-view.js';
import { GelSimulator } from './components/gel-simulator.js';
import { CrisprView } from './components/crispr-view.js';
import { SangerView } from './components/sanger-view.js';
import { SearchPanel } from './components/search-panel.js';
import { showNetworkAuditModal } from './components/network-audit.js';

class Helix51App {
  constructor() {
    this.currentTab = 'map';
    this.init();
  }

  init() {
    const mapContainer = document.getElementById('view-map');
    const seqContainer = document.getElementById('view-sequence');
    const enzContainer = document.getElementById('view-enzymes');
    const featContainer = document.getElementById('view-features');
    const primerContainer = document.getElementById('view-primers');
    const cloneContainer = document.getElementById('view-cloning');
    const gelContainer = document.getElementById('view-gel');
    const crisprContainer = document.getElementById('view-crispr');
    const sangerContainer = document.getElementById('view-sanger');
    const searchContainer = document.getElementById('search-drawer');
    const tooltipEl = document.getElementById('global-tooltip');

    // Instantiate View Components
    this.plasmidMap = new PlasmidMap(mapContainer, tooltipEl);
    this.sequenceEditor = new SequenceEditor(seqContainer);
    this.gelSimulator = new GelSimulator(gelContainer, tooltipEl);

    this.enzymesView = new EnzymesView(enzContainer, (enzymes, fragments) => {
      this.gelSimulator.loadDigestInLane(enzymes.join(' + '), fragments);
      this.switchTab('gel');
    });

    this.featuresView = new FeaturesView(featContainer, (feature, isEdit) => {
      this.openFeatureModal(feature, isEdit);
    });

    this.primersView = new PrimersView(primerContainer, (label, bands) => {
      this.gelSimulator.loadDigestInLane(label.join(' '), bands);
      this.switchTab('gel');
    });

    this.cloningView = new CloningView(cloneContainer);
    this.crisprView = new CrisprView(crisprContainer, () => {
      this.switchTab('sequence');
    });
    this.sangerView = new SangerView(sangerContainer, () => {
      this.switchTab('sequence');
    });
    this.searchPanel = new SearchPanel(searchContainer);

    this.bindToolbarEvents();
    this.bindFileEvents();
    this.bindModalEvents();
    this.bindStateSync();

    // Show initial status
    this.updateStatusBar();
  }

  switchTab(tabId) {
    this.currentTab = tabId;
    const viewMap = {
      'map': 'view-map',
      'sequence': 'view-sequence',
      'enzymes': 'view-enzymes',
      'features': 'view-features',
      'primers': 'view-primers',
      'cloning': 'view-cloning',
      'gel': 'view-gel',
      'crispr': 'view-crispr',
      'sanger': 'view-sanger'
    };

    // Update active tab buttons
    document.querySelectorAll('.tab-btn').forEach(btn => {
      if (btn.dataset.tab === tabId) btn.classList.add('active');
      else btn.classList.remove('active');
    });

    // Hide all tab views and display selected
    Object.values(viewMap).forEach(vId => {
      const el = document.getElementById(vId);
      if (el) {
        el.style.display = 'none';
        el.classList.remove('active-view');
      }
    });

    const targetEl = document.getElementById(viewMap[tabId]);
    if (targetEl) {
      targetEl.style.display = 'flex';
      targetEl.classList.add('active-view');
    }

    // Trigger re-render of components that depend on container size
    if (tabId === 'map') this.plasmidMap.render();
    if (tabId === 'sequence') {
      this.sequenceEditor.render();
      // Ensure container layout reflow has completed, then scroll to highlighted selection
      requestAnimationFrame(() => {
        setTimeout(() => {
          const scroller = targetEl.querySelector('.sequence-view-container');
          if (scroller) {
            scroller.focus({ preventScroll: true });
          }
          this.sequenceEditor.scrollToSelection(true, true);
        }, 60);
      });
    }
  }

  bindToolbarEvents() {
    // Bottom tabs
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.switchTab(btn.dataset.tab);
      });
    });

    // Undo / Redo
    const undoBtn = document.getElementById('btn-undo');
    const redoBtn = document.getElementById('btn-redo');
    undoBtn.addEventListener('click', () => state.undo());
    redoBtn.addEventListener('click', () => state.redo());

    state.subscribe('history:change', ({ canUndo, canRedo }) => {
      undoBtn.disabled = !canUndo;
      redoBtn.disabled = !canRedo;
    });

    // Keyboard Shortcuts (Ctrl+Z, Ctrl+Y, Ctrl+F)
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (e.shiftKey) state.redo();
        else state.undo();
        e.preventDefault();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        state.redo();
        e.preventDefault();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        this.toggleSearchDrawer();
        e.preventDefault();
      }
    });

    // Find & Replace button
    document.getElementById('btn-open-search').addEventListener('click', () => {
      this.toggleSearchDrawer();
    });

    // New Feature button
    document.getElementById('btn-new-feature').addEventListener('click', () => {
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
      this.openFeatureModal(initial, false);
    });

    // Consolidated COPY Dropdown Menu
    const copyMenuBtn = document.getElementById('btn-copy-menu');
    const copyDropdownMenu = document.getElementById('copy-dropdown-menu');
    const copyContainer = document.getElementById('copy-dropdown-container');

    if (copyMenuBtn && copyDropdownMenu) {
      copyMenuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        copyDropdownMenu.classList.toggle('show');
      });

      // Close menu when clicking outside or pressing Escape
      document.addEventListener('click', (e) => {
        if (copyContainer && !copyContainer.contains(e.target)) {
          copyDropdownMenu.classList.remove('show');
        }
      });

      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && copyDropdownMenu.classList.contains('show')) {
          copyDropdownMenu.classList.remove('show');
        }
      });

      // Handle copy options
      copyDropdownMenu.querySelectorAll('.copy-menu-item').forEach(item => {
        item.addEventListener('click', (e) => {
          e.stopPropagation();
          copyDropdownMenu.classList.remove('show');

          const type = item.dataset.copyType;
          const sel = state.selection;
          const seq = state.plasmid.sequence;
          const hasSel = sel && sel.start && sel.end && sel.start !== sel.end;
          const sub = (sel && sel.start && sel.end)
            ? getSubsequence(seq, sel.start, sel.end, state.plasmid.isCircular)
            : seq;

          const scopeStr = hasSel ? `Selection (${sel.start}..${sel.end})` : `Full Plasmid (${sub.length} bp)`;

          if (type === 'dna-fwd') {
            this.copyToClipboard(sub, `Copied 1. DNA 5' → 3' Forward (${sub.length} bp) [${scopeStr}]`);
          } else if (type === 'dna-rev') {
            const rc = reverseComplement(sub);
            this.copyToClipboard(rc, `Copied 2. DNA 3' → 5' Reverse (${rc.length} bp) [${scopeStr}]`);
          } else if (type === 'aa-single') {
            const aa = translateDna(sub, 0);
            this.copyToClipboard(aa, `Copied 3. Amino Acid Single Digit (${aa.length} aa) [${scopeStr}]`);
          } else if (type === 'aa-three') {
            const aa3 = translateDnaThreeLetter(sub, 0);
            const count = aa3 ? aa3.split(', ').length : 0;
            this.copyToClipboard(aa3, `Copied 4. Amino Acid 3-Letter Comma Separated (${count} aa) [${scopeStr}]`);
          }
        });
      });
    }

    // Checkbox View Toggles
    const setupToggle = (id, prop) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('change', (e) => {
          state.updateSettings({ [prop]: e.target.checked });
        });
      }
    };
    setupToggle('chk-enzymes', 'showEnzymes');
    setupToggle('chk-features', 'showFeatures');
    setupToggle('chk-primers', 'showPrimers');
    setupToggle('chk-translations', 'showTranslations');
    setupToggle('chk-both-strands', 'showBothStrands');

    // Enzyme Filter Selector (Single Cutters, Double Cutters, etc.)
    const enzymeFilterSelect = document.getElementById('sel-enzyme-filter');
    const chkEnzymes = document.getElementById('chk-enzymes');
    if (enzymeFilterSelect) {
      enzymeFilterSelect.value = state.settings.enzymeFilter || 'unique';
      enzymeFilterSelect.addEventListener('change', (e) => {
        state.updateSettings({ enzymeFilter: e.target.value });
      });
      if (chkEnzymes) {
        chkEnzymes.addEventListener('change', (e) => {
          enzymeFilterSelect.disabled = !e.target.checked;
        });
      }
    }

    // Translation Frames Selector (+1, +2 frame shifts)
    const frameSelect = document.getElementById('sel-translation-frames');
    const chkTranslations = document.getElementById('chk-translations');
    if (frameSelect) {
      frameSelect.value = state.settings.translationFrames || '+1,+2';
      frameSelect.addEventListener('change', (e) => {
        state.updateSettings({ translationFrames: e.target.value });
      });
      if (chkTranslations) {
        chkTranslations.addEventListener('change', (e) => {
          frameSelect.disabled = !e.target.checked;
        });
      }
    }

    // 3-Letter Amino Acid Code Format Toggle
    const chk3Letter = document.getElementById('chk-3letter');
    if (chk3Letter) {
      chk3Letter.checked = !!state.settings.threeLetterCodes;
      chk3Letter.addEventListener('change', (e) => {
        state.updateSettings({ threeLetterCodes: e.target.checked });
      });
    }

    // Tags & Proteases Button
    const tagsBtn = document.getElementById('btn-peptide-tags');
    if (tagsBtn) {
      tagsBtn.addEventListener('click', () => this.openTagsModal('epitope'));
    }

    // ORFs Analyzer Button
    const orfsBtn = document.getElementById('btn-analyze-orfs');
    if (orfsBtn) {
      orfsBtn.addEventListener('click', () => this.openOrfsModal());
    }

    // Theme toggle & persistent preference
    const themeBtn = document.getElementById('btn-toggle-theme');
    const themeIcon = document.getElementById('theme-icon');
    const themeText = document.getElementById('theme-text');

    const updateThemeUI = (theme) => {
      document.documentElement.setAttribute('data-theme', theme);
      if (theme === 'light') {
        if (themeIcon) themeIcon.textContent = '🌙';
        if (themeText) themeText.textContent = 'Night Mode';
      } else {
        if (themeIcon) themeIcon.textContent = '☀️';
        if (themeText) themeText.textContent = 'Day Mode';
      }
    };

    // Default to SnapGene classic Day theme or restore user's saved preference
    const savedTheme = localStorage.getItem('helix51-theme') || 'light';
    updateThemeUI(savedTheme);
    state.updateSettings({ theme: savedTheme });

    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        const current = document.documentElement.getAttribute('data-theme') || 'light';
        const next = current === 'dark' ? 'light' : 'dark';
        updateThemeUI(next);
        localStorage.setItem('helix51-theme', next);
        state.updateSettings({ theme: next });
      });
    }

    // Network audit buttons
    document.getElementById('btn-network-audit').addEventListener('click', () => showNetworkAuditModal());
    document.getElementById('status-offline-btn').addEventListener('click', () => showNetworkAuditModal());
  }

  toggleSearchDrawer() {
    const drawer = document.getElementById('search-drawer');
    drawer.classList.toggle('open');
    if (drawer.classList.contains('open')) {
      const input = drawer.querySelector('#find-query-input');
      if (input) input.focus();
    }
  }

  bindFileEvents() {
    const fileInput = document.getElementById('native-file-input');
    const openBtn = document.getElementById('btn-open-file');
    const sampleSelect = document.getElementById('sample-plasmids-select');

    openBtn.addEventListener('click', () => fileInput.click());

    fileInput.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      await this.handleFileLoad(file);
      fileInput.value = ''; // reset
    });

    // Sample plasmid dropdown
    sampleSelect.addEventListener('change', (e) => {
      const key = e.target.value;
      if (SAMPLE_PLASMIDS[key]) {
        state.loadPlasmid(SAMPLE_PLASMIDS[key], true);
      }
      sampleSelect.selectedIndex = 0; // reset
    });

    // Export GenBank
    document.getElementById('btn-export-gbk').addEventListener('click', () => {
      const text = exportGenBank(state.plasmid);
      this.downloadBlob(text, `${state.plasmid.name}.gbk`, 'text/plain');
    });

    // Export FASTA
    document.getElementById('btn-export-fasta').addEventListener('click', () => {
      const text = exportFasta(state.plasmid.name, state.plasmid.sequence);
      this.downloadBlob(text, `${state.plasmid.name}.fasta`, 'text/plain');
    });

    // Drag and drop onto window
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('drop', async (e) => {
      e.preventDefault();
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        await this.handleFileLoad(e.dataTransfer.files[0]);
      }
    });
  }

  async handleFileLoad(file) {
    const ext = file.name.split('.').pop().toLowerCase();
    try {
      if (ext === 'dna') {
        const buffer = await file.arrayBuffer();
        const plasmid = parseSnapGeneDna(buffer);
        state.loadPlasmid(plasmid, true);
        alert(`Successfully imported SnapGene plasmid "${plasmid.name}" (${plasmid.length.toLocaleString()} bp)!`);
      } else if (['gb', 'gbk'].includes(ext)) {
        const text = await file.text();
        const plasmid = parseGenBank(text);
        state.loadPlasmid(plasmid, true);
        alert(`Successfully imported GenBank plasmid "${plasmid.name}" (${plasmid.length.toLocaleString()} bp)!`);
      } else if (['fasta', 'fa'].includes(ext)) {
        const text = await file.text();
        const records = parseFasta(text);
        if (records.length > 0) {
          state.loadPlasmid({
            name: records[0].name,
            isCircular: true,
            sequence: records[0].sequence,
            features: []
          }, true);
          alert(`Successfully imported FASTA sequence "${records[0].name}" (${records[0].length.toLocaleString()} bp)!`);
        }
      } else {
        // Fallback: try parsing as text (GenBank or FASTA)
        const text = await file.text();
        if (text.startsWith('LOCUS')) {
          const plasmid = parseGenBank(text);
          state.loadPlasmid(plasmid, true);
        } else if (text.startsWith('>')) {
          const records = parseFasta(text);
          state.loadPlasmid({ name: records[0].name, sequence: records[0].sequence, features: [] }, true);
        } else {
          alert('Unsupported file format. Please open .dna, .gb, .gbk, or .fasta files.');
        }
      }
    } catch (err) {
      console.error('File load failed:', err);
      alert(`Could not load file: ${err.message}`);
    }
  }

  downloadBlob(content, filename, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  bindModalEvents() {
    const modal = document.getElementById('feature-modal');
    const closeBtns = modal.querySelectorAll('.close-feature-modal-btn');
    const saveBtn = document.getElementById('btn-save-feature-modal');

    closeBtns.forEach(b => b.addEventListener('click', () => modal.style.display = 'none'));

    // Tags & ORFs modal close buttons
    const tagsModal = document.getElementById('tags-modal');
    if (tagsModal) {
      tagsModal.querySelectorAll('.close-tags-modal-btn').forEach(b => {
        b.addEventListener('click', () => tagsModal.style.display = 'none');
      });
    }

    const orfsModal = document.getElementById('orfs-modal');
    if (orfsModal) {
      orfsModal.querySelectorAll('.close-orfs-modal-btn').forEach(b => {
        b.addEventListener('click', () => orfsModal.style.display = 'none');
      });
    }

    saveBtn.addEventListener('click', () => {
      const id = document.getElementById('modal-feature-id').value;
      const name = document.getElementById('modal-feature-name').value;
      const type = document.getElementById('modal-feature-type').value;
      const start = parseInt(document.getElementById('modal-feature-start').value, 10);
      const end = parseInt(document.getElementById('modal-feature-end').value, 10);
      const strand = parseInt(document.getElementById('modal-feature-strand').value, 10);
      const color = document.getElementById('modal-feature-color').value;
      const notes = document.getElementById('modal-feature-notes').value;

      if (!name) {
        alert('Please provide a feature name.');
        return;
      }

      if (id) {
        state.updateFeature(id, { name, type, start, end, strand, color, notes });
      } else {
        state.addFeature({ name, type, start, end, strand, color, notes });
      }

      modal.style.display = 'none';
    });
  }

  openFeatureModal(feature, isEdit) {
    const modal = document.getElementById('feature-modal');
    document.getElementById('feature-modal-title').textContent = isEdit ? 'Edit Feature' : 'Add Feature';
    document.getElementById('modal-feature-id').value = isEdit ? feature.id : '';
    document.getElementById('modal-feature-name').value = feature.name || '';
    document.getElementById('modal-feature-type').value = feature.type || 'CDS';
    document.getElementById('modal-feature-start').value = feature.start || 1;
    document.getElementById('modal-feature-end').value = feature.end || 100;
    document.getElementById('modal-feature-strand').value = feature.strand !== undefined ? feature.strand : 1;
    document.getElementById('modal-feature-color').value = feature.color || '#4a90e2';
    document.getElementById('modal-feature-notes').value = feature.notes || '';

    modal.style.display = 'flex';
  }

  openTagsModal(activeTab = 'epitope') {
    const modal = document.getElementById('tags-modal');
    const content = document.getElementById('tags-tab-content');
    
    // Tab buttons
    modal.querySelectorAll('.subtab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tagTab === activeTab);
      btn.onclick = () => this.openTagsModal(btn.dataset.tagTab);
    });

    if (activeTab === 'epitope') {
      let html = `<table class="data-table">
        <thead><tr><th>Tag</th><th>Translation</th><th>Category</th><th>DNA Coding Sequence</th><th>Action</th></tr></thead>
        <tbody>`;
      EPITOPE_TAGS.forEach(t => {
        html += `<tr>
          <td><strong>${t.name}</strong><br><small class="text-secondary">${t.description}</small></td>
          <td class="font-mono text-bold" style="color: #38bdf8;">${t.translation}</td>
          <td><span class="badge badge-purple">${t.category}</span></td>
          <td class="font-mono text-sm">${t.sequence}</td>
          <td><button class="btn btn-primary btn-small insert-tag-btn" data-name="${t.name}" data-seq="${t.sequence}" data-type="tag">Insert</button></td>
        </tr>`;
      });
      html += `</tbody></table>`;
      content.innerHTML = html;
    } else if (activeTab === 'protease') {
      let html = `<table class="data-table">
        <thead><tr><th>Protease</th><th>Cleavage Site</th><th>Cleaves</th><th>DNA Sequence</th><th>Action</th></tr></thead>
        <tbody>`;
      PROTEASE_SITES.forEach(p => {
        html += `<tr>
          <td><strong>${p.name}</strong><br><small class="text-secondary">${p.description}</small></td>
          <td class="font-mono text-bold" style="color: #f59e0b;">${p.translation}</td>
          <td><span class="badge badge-gold">${p.cleavagePoint}</span></td>
          <td class="font-mono text-sm">${p.sequence}</td>
          <td><button class="btn btn-primary btn-small insert-tag-btn" data-name="${p.name}" data-seq="${p.sequence}" data-type="protease">Insert</button></td>
        </tr>`;
      });
      html += `</tbody></table>`;
      content.innerHTML = html;
    } else if (activeTab === 'scan') {
      const matches = findPeptideTagsInSequence(state.plasmid.sequence);
      if (matches.length === 0) {
        content.innerHTML = `<div class="empty-cell" style="padding: 24px; text-align: center;">No standard epitope tags or protease sites found in the current sequence.</div>`;
      } else {
        let html = `<div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
          <span>Found <strong>${matches.length}</strong> matching tag/site(s) in active plasmid.</span>
          <button id="annotate-all-tags-btn" class="btn btn-primary btn-small">Annotate All as Features</button>
        </div>
        <table class="data-table">
          <thead><tr><th>Name</th><th>Kind</th><th>Position</th><th>Strand</th><th>Action</th></tr></thead>
          <tbody>`;
        matches.forEach(m => {
          html += `<tr>
            <td><strong>${m.name}</strong> (${m.translation})</td>
            <td><span class="badge ${m.kind.includes('Epitope') ? 'badge-purple' : 'badge-gold'}">${m.kind}</span></td>
            <td>${m.start}..${m.end} bp (${m.end - m.start + 1} bp)</td>
            <td>${m.strand === 1 ? '5\'→3\' (+1)' : '3\'→5\' (-1)'}</td>
            <td><button class="btn btn-secondary btn-small select-tag-btn" data-start="${m.start}" data-end="${m.end}">Jump to</button></td>
          </tr>`;
        });
        html += `</tbody></table>`;
        content.innerHTML = html;

        content.querySelectorAll('.select-tag-btn').forEach(btn => {
          btn.onclick = () => {
            const start = parseInt(btn.dataset.start, 10);
            const end = parseInt(btn.dataset.end, 10);
            state.setSelection(start, end);
            modal.style.display = 'none';
          };
        });

        const annAllBtn = content.querySelector('#annotate-all-tags-btn');
        if (annAllBtn) {
          annAllBtn.onclick = () => {
            matches.forEach(m => {
              state.addFeature({
                name: m.name,
                type: m.kind.includes('Epitope') ? 'tag' : 'misc_feature',
                start: m.start,
                end: m.end,
                strand: m.strand,
                color: m.kind.includes('Epitope') ? '#a855f7' : '#f59e0b',
                notes: `${m.kind}: ${m.translation} (${m.description})`
              });
            });
            alert(`Annotated ${matches.length} tag(s) as features in workspace!`);
            modal.style.display = 'none';
          };
        }
      }
    }

    // Attach insert button handlers
    content.querySelectorAll('.insert-tag-btn').forEach(btn => {
      btn.onclick = () => {
        const name = btn.dataset.name;
        const seq = btn.dataset.seq;
        const type = btn.dataset.type === 'tag' ? 'tag' : 'misc_feature';
        const color = btn.dataset.type === 'tag' ? '#a855f7' : '#f59e0b';
        const cur = state.cursorPos || 1;
        
        const oldSeq = state.plasmid.sequence;
        const newSeq = oldSeq.substring(0, cur - 1) + seq + oldSeq.substring(cur - 1);
        state.setSequence(newSeq, `Insert ${name}`);
        state.addFeature({
          name: name,
          type: type,
          start: cur,
          end: cur + seq.length - 1,
          strand: 1,
          color: color,
          notes: `Inserted ${name} coding sequence`
        });
        state.setSelection(cur, cur + seq.length - 1);
        modal.style.display = 'none';
      };
    });

    modal.style.display = 'flex';
  }

  openOrfsModal() {
    const modal = document.getElementById('orfs-modal');
    const minLenSelect = document.getElementById('orf-min-len-select');
    const summary = document.getElementById('orf-count-summary');
    const tableContainer = document.getElementById('orfs-table-container');

    const updateOrfList = () => {
      const minLen = parseInt(minLenSelect.value, 10);
      const orfs = findOpenReadingFrames(state.plasmid.sequence, { minLengthBp: minLen });
      summary.textContent = `Found ${orfs.length} ORF(s) ≥ ${minLen} bp (${Math.floor(minLen/3)} aa)`;

      if (orfs.length === 0) {
        tableContainer.innerHTML = `<div class="empty-cell" style="padding: 24px; text-align: center;">No ORFs found meeting minimum length criteria.</div>`;
        return;
      }

      let html = `<table class="data-table">
        <thead>
          <tr>
            <th>Name / ID</th>
            <th>Frame</th>
            <th>Coordinates</th>
            <th>Length (bp)</th>
            <th>Length (aa)</th>
            <th>Protein MW</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>`;

      orfs.forEach(orf => {
        const approxMw = (orf.lengthAa * 110 / 1000).toFixed(1);
        html += `<tr>
          <td><strong>${orf.name}</strong></td>
          <td><span class="badge ${orf.strand === 1 ? 'badge-blue' : 'badge-crimson'}">${orf.frame}</span></td>
          <td class="font-mono">${orf.start}..${orf.end}</td>
          <td>${orf.lengthBp.toLocaleString()} bp</td>
          <td>${orf.lengthAa} aa</td>
          <td>${approxMw} kDa</td>
          <td>
            <button class="btn btn-secondary btn-small jump-orf-btn" data-start="${orf.start}" data-end="${orf.end}">Select</button>
            <button class="btn btn-primary btn-small annotate-orf-btn" data-name="${orf.name}" data-start="${orf.start}" data-end="${orf.end}" data-strand="${orf.strand}">+ Annotate CDS</button>
          </td>
        </tr>`;
      });

      html += `</tbody></table>`;
      tableContainer.innerHTML = html;

      tableContainer.querySelectorAll('.jump-orf-btn').forEach(btn => {
        btn.onclick = () => {
          const s = parseInt(btn.dataset.start, 10);
          const e = parseInt(btn.dataset.end, 10);
          state.setSelection(s, e);
          modal.style.display = 'none';
        };
      });

      tableContainer.querySelectorAll('.annotate-orf-btn').forEach(btn => {
        btn.onclick = () => {
          const name = btn.dataset.name;
          const s = parseInt(btn.dataset.start, 10);
          const e = parseInt(btn.dataset.end, 10);
          const strand = parseInt(btn.dataset.strand, 10);
          state.addFeature({
            name: name,
            type: 'CDS',
            start: s,
            end: e,
            strand: strand,
            color: '#10b981',
            notes: `Open Reading Frame: ${e - s + 1} bp (${Math.floor((e - s + 1)/3)} aa)`
          });
          state.setSelection(s, e);
          alert(`Added "${name}" as a CDS feature!`);
          modal.style.display = 'none';
        };
      });
    };

    minLenSelect.onchange = updateOrfList;
    updateOrfList();
    modal.style.display = 'flex';
  }

  copyToClipboard(text, successMessage) {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        this.showToast(successMessage);
      }).catch(() => {
        this.fallbackCopy(text, successMessage);
      });
    } else {
      this.fallbackCopy(text, successMessage);
    }
  }

  fallbackCopy(text, successMessage) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      this.showToast(successMessage);
    } catch {
      alert(successMessage);
    }
    document.body.removeChild(ta);
  }

  showToast(message) {
    let toast = document.getElementById('helix-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'helix-toast';
      toast.className = 'helix-toast';
      document.body.appendChild(toast);
    }
    toast.innerHTML = `<span class="toast-icon">📋</span> ${message}`;
    toast.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      toast.classList.remove('show');
    }, 2500);
  }

  bindStateSync() {
    state.subscribe('plasmid:change', () => this.updateStatusBar());
    state.subscribe('selection:change', () => this.updateStatusBar());
  }

  updateStatusBar() {
    const plasmid = state.plasmid;
    const sel = state.selection;
    const len = plasmid.sequence.length;

    document.getElementById('status-plasmid-name').textContent = plasmid.name;
    document.getElementById('status-plasmid-len').textContent = `${len.toLocaleString()} bp`;
    document.getElementById('status-topology').textContent = plasmid.isCircular ? 'Circular' : 'Linear';
    document.getElementById('status-cursor').textContent = `Cursor: ${state.cursorPos}`;
    document.getElementById('status-selection').textContent = sel.length > 0 ? `Selection: ${sel.start}..${sel.end} (${sel.length} bp)` : 'Selection: None';
    document.getElementById('status-gc').textContent = `GC: ${calculateGcContent(plasmid.sequence)}%`;
  }
}

// Start Application on DOM Ready
window.addEventListener('DOMContentLoaded', () => {
  window.app = new Helix51App();
});
