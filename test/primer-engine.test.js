import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reverseComplement } from '../js/bio/dna-utils.js';
import {
  analyzePrimer,
  designPrimers,
  simulatePcr
} from '../js/bio/primer-engine.js';

test('Primer Engine - Primer Analysis', () => {
  const primer = 'CGCGAATTCGAATTCGCG';
  const res = analyzePrimer(primer);
  assert.ok(res);
  assert.equal(res.length, 18);
  assert.ok(res.tm > 45 && res.tm < 70);
  assert.ok(res.gc > 40 && res.gc < 70);
  assert.equal(res.hasGcClamp, true);
});

test('Primer Engine - Automated Primer Design', () => {
  // Realistic 600 bp template sequence with ~50% GC throughout
  const template = 'ATGCTCGAGATCGATCGGATCCTAGCTAGCATGCTCGAGATCGATC'.repeat(15);
  const design = designPrimers(template, 150, 400);

  assert.ok(design.pairs.length > 0, 'Should design valid primer pairs');
  const topPair = design.pairs[0];
  assert.ok(topPair.forward.analysis.tm >= 50);
  assert.ok(topPair.reverse.analysis.tm >= 50);
  assert.ok(topPair.tmDifference <= 4.5);
  assert.ok(topPair.ampliconSize > 100);
});

test('Primer Engine - PCR Simulation', () => {
  const fwd = 'ATGCGATCGATCGATCGATC'; // 20 nt
  const rev = 'GCTAGCTAGCTAGCTAGCTA'; // 20 nt
  const template = fwd + 'AAACCCGGGTTT'.repeat(20) + reverseComplement(rev);

  const pcr = simulatePcr(template, fwd, rev, false);
  assert.equal(pcr.success, true);
  assert.equal(pcr.ampliconLength, template.length);
  assert.ok(pcr.recommendedTa > 40, `Ta should be > 40, got ${pcr.recommendedTa}`);
});
