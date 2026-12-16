import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  RESTRICTION_ENZYMES,
  findRestrictionSites,
  groupSitesByEnzyme,
  simulateDigest,
  getCutDetails
} from '../js/bio/restriction-enzymes.js';

test('Restriction Enzymes - Database Integrity', () => {
  assert.ok(RESTRICTION_ENZYMES.length >= 40, 'Should have rich library of enzymes');
  const ecoRI = RESTRICTION_ENZYMES.find(e => e.name === 'EcoRI');
  assert.equal(ecoRI.site, 'GAATTC');
  assert.equal(ecoRI.cutTop, 1);
  assert.equal(ecoRI.cutBottom, 5);
  assert.equal(ecoRI.overhang, "5'");
});

test('Restriction Enzymes - Cut Site Detection (Linear & Circular)', () => {
  // Test EcoRI (GAATTC) and BamHI (GGATCC)
  const testSeq = 'AAAAGAATTCCCCCGGATCCTTTT';
  const eco = RESTRICTION_ENZYMES.filter(e => e.name === 'EcoRI' || e.name === 'BamHI');
  const sites = findRestrictionSites(testSeq, false, eco);

  assert.equal(sites.length, 2);
  assert.equal(sites[0].enzyme, 'EcoRI');
  assert.equal(sites[0].cutPosition, 5); // 0-based 4 + 1
  assert.equal(sites[1].enzyme, 'BamHI');

  // Test circular boundary wrap: Site split between end and start of circular plasmid
  // EcoRI GAATTC: ending with GAA and starting with TTC
  const circularSeq = 'TTCXXXXXXXXGAA';
  const circSites = findRestrictionSites(circularSeq, true, RESTRICTION_ENZYMES.filter(e => e.name === 'EcoRI'));
  assert.equal(circSites.length, 1);
  assert.equal(circSites[0].enzyme, 'EcoRI');
});

test('Restriction Enzymes - Grouping and Frequency', () => {
  const testSeq = 'GAATTC' + 'A'.repeat(50) + 'GAATTC' + 'T'.repeat(50) + 'GGATCC';
  const sites = findRestrictionSites(testSeq, true, RESTRICTION_ENZYMES);
  const grouped = groupSitesByEnzyme(sites, RESTRICTION_ENZYMES);

  const ecoEntry = grouped.find(g => g.enzyme.name === 'EcoRI');
  const bamEntry = grouped.find(g => g.enzyme.name === 'BamHI');
  const hindEntry = grouped.find(g => g.enzyme.name === 'HindIII');

  assert.equal(ecoEntry.count, 2); // double cutter
  assert.equal(bamEntry.count, 1); // single cutter (unique)
  assert.equal(hindEntry.count, 0); // non-cutter

  // Categorization verification
  const singleCutters = grouped.filter(g => g.count === 1);
  const doubleCutters = grouped.filter(g => g.count === 2);
  const nonCutters = grouped.filter(g => g.count === 0);

  assert.ok(singleCutters.some(g => g.enzyme.name === 'BamHI'));
  assert.ok(doubleCutters.some(g => g.enzyme.name === 'EcoRI'));
  assert.ok(nonCutters.some(g => g.enzyme.name === 'HindIII'));
});

test('Restriction Enzymes - Digest Simulation and Fragment Calculation', () => {
  // Circular 1000 bp plasmid with EcoRI at 200 and BamHI at 700
  // Fragment 1: 200 -> 700 = 500 bp
  // Fragment 2: 700 -> 200 (wrap) = 500 bp
  let seq = 'A'.repeat(199) + 'GAATTC' + 'A'.repeat(494) + 'GGATCC' + 'A'.repeat(295);
  // Cut 1 is at 200, Cut 2 is at 700
  const fragments = simulateDigest(seq, ['EcoRI', 'BamHI'], true);
  assert.equal(fragments.length, 2);
  assert.equal(fragments[0].size + fragments[1].size, seq.length);

  // Single cut on circular plasmid linearizes it (1 fragment of full length)
  const linearized = simulateDigest(seq, ['EcoRI'], true);
  assert.equal(linearized.length, 1);
  assert.equal(linearized[0].size, seq.length);
});

test('Restriction Enzymes - Cut Details (5\' Sticky, 3\' Sticky, Blunt, 0-Offset, Type IIS)', () => {
  // 1. EcoRI (5' sticky): 5'-G▼AATTC-3' / 3'-CTTAA▲G-5'
  const ecoSeq = 'AAAAGAATTCTTTT';
  const ecoSite = findRestrictionSites(ecoSeq, false, RESTRICTION_ENZYMES.filter(e => e.name === 'EcoRI'))[0];
  const ecoDetails = getCutDetails(ecoSite, ecoSeq, false);

  assert.equal(ecoDetails.enzyme, 'EcoRI');
  assert.equal(ecoDetails.matchedSeq, 'GAATTC');
  assert.deepEqual(ecoDetails.sitePositions, [5, 6, 7, 8, 9, 10]);
  assert.equal(ecoDetails.topCutAfter, 5);
  assert.equal(ecoDetails.bottomCutAfter, 9);
  assert.equal(ecoDetails.overhang, "5'");
  assert.equal(ecoDetails.isSticky, true);
  assert.equal(ecoDetails.isBlunt, false);
  assert.equal(ecoDetails.overhangLength, 4);
  assert.equal(ecoDetails.overhangSeqTop, 'AATT');
  assert.deepEqual(ecoDetails.overhangPositions, [6, 7, 8, 9]);
  assert.equal(ecoDetails.topStrandFormatted, "5'-G▼AATTC-3'");
  assert.equal(ecoDetails.bottomStrandFormatted, "3'-CTTAA▲G-5'");

  // 2. PstI (3' sticky): 5'-CTGCA▼G-3' / 3'-G▲ACGTC-5'
  const pstSeq = 'CCCCCTGCAGGGGG';
  const pstSite = findRestrictionSites(pstSeq, false, RESTRICTION_ENZYMES.filter(e => e.name === 'PstI'))[0];
  const pstDetails = getCutDetails(pstSite, pstSeq, false);

  assert.equal(pstDetails.overhang, "3'");
  assert.equal(pstDetails.isSticky, true);
  assert.equal(pstDetails.topCutAfter, 9);
  assert.equal(pstDetails.bottomCutAfter, 5);
  assert.equal(pstDetails.overhangSeqTop, 'TGCA');
  assert.equal(pstDetails.topStrandFormatted, "5'-CTGCA▼G-3'");
  assert.equal(pstDetails.bottomStrandFormatted, "3'-G▲ACGTC-5'");

  // 3. EcoRV (blunt): 5'-GAT▼ATC-3' / 3'-CTA▲TAG-5'
  const rvSeq = 'AAAAGATATCTTTT';
  const rvSite = findRestrictionSites(rvSeq, false, RESTRICTION_ENZYMES.filter(e => e.name === 'EcoRV'))[0];
  const rvDetails = getCutDetails(rvSite, rvSeq, false);

  assert.equal(rvDetails.overhang, 'blunt');
  assert.equal(rvDetails.isBlunt, true);
  assert.equal(rvDetails.isSticky, false);
  assert.equal(rvDetails.overhangLength, 0);
  assert.equal(rvDetails.overhangSeqTop, '');
  assert.deepEqual(rvDetails.overhangPositions, []);
  assert.equal(rvDetails.topCutAfter, 7);
  assert.equal(rvDetails.bottomCutAfter, 7);
  assert.equal(rvDetails.topStrandFormatted, "5'-GAT▼ATC-3'");
  assert.equal(rvDetails.bottomStrandFormatted, "3'-CTA▲TAG-5'");

  // 4. Sau3AI (0-offset at position 1 of linear DNA): 5'-▼GATC-3' / 3'-CTAG▲-5'
  const sauSeq = 'GATCAAAA';
  const sauSite = findRestrictionSites(sauSeq, false, RESTRICTION_ENZYMES.filter(e => e.name === 'Sau3AI'))[0];
  const sauDetails = getCutDetails(sauSite, sauSeq, false);

  assert.equal(sauDetails.topCutAfter, 0);
  assert.equal(sauDetails.topCutBefore, 1);
  assert.equal(sauDetails.bottomCutAfter, 4);
  assert.equal(sauDetails.overhangSeqTop, 'GATC');
  assert.equal(sauDetails.overhang, "5'");

  // 5. Type IIS BsaI on forward (+) and reverse (-) strands (cleaves outside recognition motif)
  const bsaFwdSeq = 'AAAGGTCTCTACGTAAA';
  const bsaFwdSite = findRestrictionSites(bsaFwdSeq, false, RESTRICTION_ENZYMES.filter(e => e.name === 'BsaI'))[0];
  const bsaFwdDetails = getCutDetails(bsaFwdSite, bsaFwdSeq, false);

  assert.equal(bsaFwdDetails.strand, 1);
  assert.equal(bsaFwdDetails.matchedSeq, 'GGTCTC');
  assert.deepEqual(bsaFwdDetails.sitePositions, [4, 5, 6, 7, 8, 9]);
  assert.equal(bsaFwdDetails.topCutAfter, 10);
  assert.equal(bsaFwdDetails.bottomCutAfter, 14);
  assert.equal(bsaFwdDetails.overhangSeqTop, 'ACGT');
  assert.deepEqual(bsaFwdDetails.overhangPositions, [11, 12, 13, 14]);

  // Reverse strand BsaI: GGTCTC(1/5) -> spacer 'A' (pos 7), 4-bp 5' overhang 'ACGT' (pos 3..6)
  const bsaRevSeq = 'AAACGTAGAGACCAAA';
  const bsaRevSite = findRestrictionSites(bsaRevSeq, false, RESTRICTION_ENZYMES.filter(e => e.name === 'BsaI'))[0];
  const bsaRevDetails = getCutDetails(bsaRevSite, bsaRevSeq, false);

  assert.equal(bsaRevDetails.strand, -1);
  assert.equal(bsaRevDetails.matchedSeq, 'GAGACC');
  assert.equal(bsaRevDetails.overhang, "5'");
  assert.equal(bsaRevDetails.overhangLength, 4);
  assert.equal(bsaRevDetails.topCutAfter, 2);
  assert.equal(bsaRevDetails.bottomCutAfter, 6);
  assert.equal(bsaRevDetails.overhangSeqTop, 'ACGT');
  assert.deepEqual(bsaRevDetails.overhangPositions, [3, 4, 5, 6]);

  // 6. Circular wrap-around recognition site
  const circSeq = 'TTCAAAAAAAAAAGAA';
  const circSite = findRestrictionSites(circSeq, true, RESTRICTION_ENZYMES.filter(e => e.name === 'EcoRI'))[0];
  const circDetails = getCutDetails(circSite, circSeq, true);

  assert.equal(circDetails.matchedSeq, 'GAATTC');
  assert.deepEqual(circDetails.sitePositions, [14, 15, 16, 1, 2, 3]);
  assert.equal(circDetails.topCutAfter, 14);
  assert.equal(circDetails.bottomCutAfter, 2);
  assert.equal(circDetails.overhangSeqTop, 'AATT');
});
