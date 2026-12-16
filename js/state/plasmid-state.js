/**
 * Helix51 Central Reactive Plasmid State & Event Bus
 * Synchronizes plasmid map, sequence editor, enzyme list, features, primers, and cloning.
 */

import { cleanDnaSequence, getFeatureLength } from '../bio/dna-utils.js';
import { SAMPLE_PLASMIDS } from '../bio/sample-library.js';

class PlasmidState {
  constructor() {
    this.listeners = new Map();
    this.historyStack = [];
    this.redoStack = [];
    this.maxHistory = 30;

    // Default starting state
    this.plasmid = {
      name: 'pUC19',
      isCircular: true,
      sequence: '',
      features: [],
      primers: []
    };

    this.selection = {
      start: null,
      end: null,
      length: 0
    };

    this.cursorPos = 1;
    this.activeFeatureId = null;
    this.activeEnzymeSite = null;

    this.settings = {
      activeTab: 'map', // 'map', 'sequence', 'enzymes', 'features', 'primers', 'cloning', 'gel'
      showEnzymes: true,
      showFeatures: true,
      showPrimers: true,
      showTranslations: true,
      showBothStrands: true,
      translationFrames: '+1,+2', // '+1', '+1,+2', '+1,+2,+3', 'all6'
      threeLetterCodes: false, // SnapGene three-letter amino acid codes (Met, Ala, Leu)
      enzymeFilter: 'unique', // 'unique', 'all', '6-plus', 'blunt', 'sticky'
      mapType: 'circular', // 'circular', 'linear'
      theme: 'dark',
      zoom: 1.0
    };

    // Initialize with preloaded pUC19
    this.loadPlasmid(SAMPLE_PLASMIDS.pUC19 || {
      name: 'Default_Plasmid',
      isCircular: true,
      sequence: 'ATGC',
      features: []
    }, false);
  }

  // Pub/Sub Event System
  subscribe(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(callback);
    return () => this.listeners.get(event).delete(callback);
  }

  emit(event, data) {
    if (this.listeners.has(event)) {
      for (const cb of this.listeners.get(event)) {
        try {
          cb(data);
        } catch (err) {
          console.error(`Error in event listener for ${event}:`, err);
        }
      }
    }
  }

  pushHistory(description = 'Edit') {
    const snapshot = {
      sequence: this.plasmid.sequence,
      features: JSON.parse(JSON.stringify(this.plasmid.features)),
      isCircular: this.plasmid.isCircular,
      name: this.plasmid.name,
      description
    };
    this.historyStack.push(snapshot);
    if (this.historyStack.length > this.maxHistory) {
      this.historyStack.shift();
    }
    this.redoStack = []; // clear redo on new action
    this.emit('history:change', { canUndo: this.canUndo(), canRedo: this.canRedo() });
  }

  canUndo() {
    return this.historyStack.length > 0;
  }

  canRedo() {
    return this.redoStack.length > 0;
  }

  undo() {
    if (!this.canUndo()) return;
    const current = {
      sequence: this.plasmid.sequence,
      features: JSON.parse(JSON.stringify(this.plasmid.features)),
      isCircular: this.plasmid.isCircular,
      name: this.plasmid.name
    };
    this.redoStack.push(current);

    const prev = this.historyStack.pop();
    this.plasmid.sequence = prev.sequence;
    this.plasmid.features = prev.features;
    this.plasmid.isCircular = prev.isCircular;
    this.plasmid.name = prev.name;

    this.emit('plasmid:change', this.plasmid);
    this.emit('history:change', { canUndo: this.canUndo(), canRedo: this.canRedo() });
  }

  redo() {
    if (!this.canRedo()) return;
    const current = {
      sequence: this.plasmid.sequence,
      features: JSON.parse(JSON.stringify(this.plasmid.features)),
      isCircular: this.plasmid.isCircular,
      name: this.plasmid.name
    };
    this.historyStack.push(current);

    const next = this.redoStack.pop();
    this.plasmid.sequence = next.sequence;
    this.plasmid.features = next.features;
    this.plasmid.isCircular = next.isCircular;
    this.plasmid.name = next.name;

    this.emit('plasmid:change', this.plasmid);
    this.emit('history:change', { canUndo: this.canUndo(), canRedo: this.canRedo() });
  }

  loadPlasmid(plasmidData, recordHistory = false) {
    if (recordHistory) {
      this.pushHistory('Load Plasmid');
    } else {
      this.historyStack = [];
      this.redoStack = [];
    }

    const cleanSeq = cleanDnaSequence(plasmidData.sequence || '');
    this.plasmid = {
      name: plasmidData.name || 'Untitled_Plasmid',
      isCircular: plasmidData.isCircular ?? true,
      sequence: cleanSeq,
      features: (plasmidData.features || []).map((f, i) => ({
        id: f.id || `feat_${Date.now()}_${i}`,
        name: f.name || 'Feature',
        type: f.type || 'misc_feature',
        start: f.start || 1,
        end: f.end || 1,
        strand: f.strand ?? 1,
        color: f.color || '#4a90e2',
        notes: f.notes || ''
      })),
      primers: (plasmidData.primers || []).map((p, i) => ({
        id: p.id || `primer_${Date.now()}_${i}`,
        name: p.name || 'Primer',
        sequence: cleanDnaSequence(p.sequence),
        color: p.color || '#e67e22'
      }))
    };

    this.clearSelection();
    this.emit('plasmid:change', this.plasmid);
    this.emit('history:change', { canUndo: this.canUndo(), canRedo: this.canRedo() });
  }

  setSequence(newSequence, desc = 'Edit Sequence') {
    const clean = cleanDnaSequence(newSequence);
    if (clean === this.plasmid.sequence) return;

    this.pushHistory(desc);
    this.plasmid.sequence = clean;
    this.emit('plasmid:change', this.plasmid);
  }

  setSelection(start, end) {
    if (start === null || end === null) {
      this.clearSelection();
      return;
    }
    const len = this.plasmid.sequence.length;
    if (len === 0) return;

    // Normalize coordinates [1, len]
    let s = Math.max(1, Math.min(start, len));
    let e = Math.max(1, Math.min(end, len));
    const selLen = getFeatureLength(s, e, len, this.plasmid.isCircular);

    this.selection = { start: s, end: e, length: selLen };
    this.cursorPos = s;
    this.emit('selection:change', this.selection);
  }

  clearSelection() {
    this.selection = { start: null, end: null, length: 0 };
    this.activeFeatureId = null;
    this.activeEnzymeSite = null;
    this.emit('selection:change', this.selection);
  }

  selectFeature(featureId) {
    const f = this.plasmid.features.find(item => item.id === featureId);
    if (f) {
      this.activeFeatureId = featureId;
      this.setSelection(f.start, f.end);
      this.emit('feature:select', f);
    }
  }

  addFeature(feature) {
    this.pushHistory(`Add Feature: ${feature.name || 'Feature'}`);
    const newFeat = {
      id: feature.id || `feat_${Date.now()}`,
      name: feature.name || 'New_Feature',
      type: feature.type || 'misc_feature',
      start: feature.start || 1,
      end: feature.end || 1,
      strand: feature.strand ?? 1,
      color: feature.color || '#4a90e2',
      notes: feature.notes || ''
    };
    this.plasmid.features.push(newFeat);
    this.emit('plasmid:change', this.plasmid);
    return newFeat;
  }

  updateFeature(id, updates) {
    const idx = this.plasmid.features.findIndex(f => f.id === id);
    if (idx !== -1) {
      this.pushHistory(`Update Feature: ${this.plasmid.features[idx].name}`);
      this.plasmid.features[idx] = {
        ...this.plasmid.features[idx],
        ...updates
      };
      this.emit('plasmid:change', this.plasmid);
    }
  }

  deleteFeature(id) {
    const idx = this.plasmid.features.findIndex(f => f.id === id);
    if (idx !== -1) {
      this.pushHistory(`Delete Feature: ${this.plasmid.features[idx].name}`);
      this.plasmid.features.splice(idx, 1);
      if (this.activeFeatureId === id) this.activeFeatureId = null;
      this.emit('plasmid:change', this.plasmid);
    }
  }

  addPrimer(primer) {
    this.pushHistory(`Add Primer: ${primer.name || 'Primer'}`);
    const newPrimer = {
      id: primer.id || `primer_${Date.now()}`,
      name: primer.name || 'New_Primer',
      sequence: cleanDnaSequence(primer.sequence),
      color: primer.color || '#e67e22'
    };
    this.plasmid.primers.push(newPrimer);
    this.emit('plasmid:change', this.plasmid);
    return newPrimer;
  }

  deletePrimer(id) {
    const idx = this.plasmid.primers.findIndex(p => p.id === id);
    if (idx !== -1) {
      this.pushHistory(`Delete Primer: ${this.plasmid.primers[idx].name}`);
      this.plasmid.primers.splice(idx, 1);
      this.emit('plasmid:change', this.plasmid);
    }
  }

  updateSettings(newSettings) {
    this.settings = { ...this.settings, ...newSettings };
    this.emit('settings:change', this.settings);
  }
}

export const state = new PlasmidState();
