import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  simulateRestrictionLigation,
  simulateGoldenGate,
  simulateGibsonAssembly,
  findHomologyOverlap,
  designGibsonPrimers,
  simulateAnnealOligos,
  simulateTACloning
} from '../js/bio/cloning-engine.js';

test('Molecular Cloning - Restriction Ligation', () => {
  // Vector has EcoRI and BamHI sites
  const vectorSeq = 'AAAAAGAATTC' + 'C'.repeat(500) + 'GGATCCTTTTT';
  const insertSeq = 'CCCCGAATTC' + 'G'.repeat(200) + 'GGATCCAAAA';

  const vector = {
    name: 'pVector',
    sequence: vectorSeq,
    isCircular: true,
    features: [{ name: 'AmpR', start: 50, end: 200, strand: 1, type: 'CDS' }]
  };

  const insert = {
    name: 'GeneOfInterest',
    sequence: insertSeq,
    isCircular: false,
    features: [{ name: 'GFP', start: 20, end: 180, strand: 1, type: 'CDS' }]
  };

  const clone = simulateRestrictionLigation(
    vector,
    'EcoRI',
    'BamHI',
    insert,
    'EcoRI',
    'BamHI'
  );

  assert.equal(clone.success, true);
  assert.ok(clone.sequence.length > 500);
  assert.ok(clone.features.length >= 2, 'Should combine vector and insert features');
});

test('Molecular Cloning - Golden Gate Assembly', () => {
  // BsaI: GGTCTC(1/5)
  const vector = 'GGTCTCAAAATTTT' + 'A'.repeat(500) + 'AAAAGAGACC';
  const insert1 = 'GGTCTCAGATTTTTTGAGACC';
  const res = simulateGoldenGate(vector, [insert1], 'BsaI');

  assert.equal(res.success, true);
  assert.ok(res.sequence.length > 0);
  assert.equal(res.isCircular, true);
});

test('Molecular Cloning - Gibson Homology Overlap Detection', () => {
  const seqA = 'ACGTACGT' + 'GATCGATCGATCGATC'; // 16 bp tail
  const seqB = 'GATCGATCGATCGATC' + 'TGCATGCA'; // 16 bp head
  const overlap = findHomologyOverlap(seqA, seqB, 15, 30);

  assert.equal(overlap.length, 16);
  assert.equal(overlap.sequence, 'GATCGATCGATCGATC');
});

test('Molecular Cloning - Gibson Assembly Simulation', () => {
  const overlap1 = 'GATCGATCGATCGATC'; // 16 bp overlap
  const overlap2 = 'TGCATGCAACGTACGT'; // 16 bp overlap

  const vector = {
    name: 'pGibsonVec',
    sequence: overlap2 + 'A'.repeat(500) + overlap1,
    features: [{ name: 'AmpR', start: 50, end: 350, strand: 1, type: 'CDS' }]
  };

  const insert = {
    name: 'GFP_Insert',
    sequence: overlap1 + 'C'.repeat(300) + overlap2,
    features: [{ name: 'GFP', start: 20, end: 280, strand: 1, type: 'CDS' }]
  };

  const assembled = simulateGibsonAssembly(vector, [insert], { minOverlap: 15 });
  assert.equal(assembled.success, true);
  assert.equal(assembled.isCircular, true);
  assert.equal(assembled.junctions.length, 2);
  assert.ok(assembled.junctions[0].hasSufficientOverlap);
  assert.ok(assembled.junctions[1].hasSufficientOverlap);
  // Recombinant size should be 532 + 332 - 16 - 16 = 832 bp (each overlap counted once)
  assert.equal(assembled.length, 832);
  assert.equal(assembled.features.length, 2);
});

test('Molecular Cloning - Automated Gibson Primer Design', () => {
  const vector = 'A'.repeat(200) + 'ACGTACGTACGTACGTACGT' + 'C'.repeat(200);
  const insert = 'ATGGTGAGCAAGGGCGAGGAGCTGTTCACCGGGGTGGTGCCCATCCTGGTCGAGCTGGAC';
  const primers = designGibsonPrimers(vector, insert, { homologyLen: 20, primingCoreLen: 20 });

  assert.equal(primers.success, true);
  assert.equal(primers.forwardPrimer.homologyArm.length, 20);
  assert.equal(primers.forwardPrimer.annealingCore.length, 20);
  assert.equal(primers.forwardPrimer.totalLength, 40);
  assert.equal(primers.reversePrimer.totalLength, 40);
});

test('Molecular Cloning - Anneal Oligos Simulation', () => {
  // Common CRISPR sgRNA cloning into BsmBI site:
  // Top oligo:    5'-CACCGTGTACGTCAGTAGCT-3' (4 nt CACC 5' overhang)
  // Bottom oligo: 5'-AAACAGCTACTGACGTACAC-3' (4 nt AAAC 5' overhang, pairs with GTGT...-5')
  const topOligo = 'CACCGTGTACGTCAGTAGCT';
  const botOligo = 'AAACAGCTACTGACGTACAC';
  const vector = {
    name: 'pLentiCRISPRv2',
    sequence: 'A'.repeat(500),
    features: [{ name: 'AmpR', start: 50, end: 350, strand: 1, type: 'CDS' }]
  };

  const res = simulateAnnealOligos(vector, topOligo, botOligo, { insertName: 'EGFP_sgRNA' });
  assert.equal(res.success, true);
  assert.equal(res.insertSize, topOligo.length);
  assert.equal(res.length, 500 + topOligo.length);
  assert.ok(res.features.some(f => f.name === 'EGFP_sgRNA'));
});

test('Molecular Cloning - TA Cloning Simulation', () => {
  const vector = {
    name: 'pGEM-T',
    sequence: 'T'.repeat(3000),
    features: [{ name: 'AmpR', start: 100, end: 900, strand: 1, type: 'CDS' }]
  };
  const insert = 'ATGGTGAGCAAGGGCGAGGAGCTGTTCACCGGGGTGGTGCCCATCCTGGTCGAGCTGGAC'; // GFP fragment

  // Forward orientation
  const cloneFwd = simulateTACloning(vector, insert, { orientation: 'forward', insertName: 'GFP_PCR' });
  assert.equal(cloneFwd.success, true);
  assert.equal(cloneFwd.orientation, 'forward');
  assert.equal(cloneFwd.length, 3000 + insert.length);
  assert.equal(cloneFwd.features[1].strand, 1);

  // Reverse orientation
  const cloneRev = simulateTACloning(vector, insert, { orientation: 'reverse', insertName: 'GFP_PCR' });
  assert.equal(cloneRev.success, true);
  assert.equal(cloneRev.orientation, 'reverse');
  assert.equal(cloneRev.features[1].strand, -1);
});
