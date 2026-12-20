/**
 * Helix51 In-App Scientific Self-Test & Validation Suite
 * Runs deterministic bioinformatics invariants directly inside the browser (or Node.js)
 * with zero external network I/O to verify core scientific correctness live on the user's machine.
 */

import { reverseComplement, translateDna, calculateTm, calculateGcContent } from './dna-utils.js';
import { RESTRICTION_ENZYMES, findRestrictionSites, simulateDigest, getCutDetails } from './restriction-enzymes.js';
import { simulatePcr } from './primer-engine.js';
import { simulateGibsonAssembly, designSiteDirectedMutagenesis, domesticateSequenceForGoldenGate } from './cloning-engine.js';
import { findCrisprGuides } from './crispr-engine.js';
import { generateDemoSangerRead, alignReadToReference } from './sanger-engine.js';

export function runScientificSelfTest() {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const checks = [];

  const runCheck = (id, name, fn) => {
    const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
    try {
      const detail = fn();
      const ms = Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start) * 100) / 100;
      checks.push({ id, name, passed: true, detail, ms });
    } catch (err) {
      const ms = Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start) * 100) / 100;
      checks.push({ id, name, passed: false, detail: err.message, ms });
    }
  };

  const assertEq = (actual, expected, msg) => {
    if (actual !== expected) throw new Error(`${msg} (got ${actual}, expected ${expected})`);
  };

  runCheck('revcomp', 'Reverse-Complement Involution (IUPAC)', () => {
    const s = 'ATGGCTAGCRYSWKMBDHVN';
    assertEq(reverseComplement(reverseComplement(s)), s, 'Double reverse-complement must equal original');
    assertEq(reverseComplement('GAATTC'), 'GAATTC', 'EcoRI palindrome check');
    return 'Palindromic & IUPAC involution verified';
  });

  runCheck('translation', 'Genetic Code Translation (GFP N-terminus)', () => {
    const gfp = 'ATGAGTAAAGGAGAAGAACTTTTCACTGGAGTTGTC';
    assertEq(translateDna(gfp), 'MSKGEELFTGVV', 'GFP translation mismatch');
    return '12/12 amino acids exact match (MSKGEELFTGVV)';
  });

  runCheck('thermo', 'GC% & Nearest-Neighbor Tm Calculation', () => {
    assertEq(calculateGcContent('GCGCATAT'), 50, 'GC% check');
    const tm = calculateTm('GCTAGCTAGCTAGCTAGCTA');
    if (!(tm > 45 && tm < 70)) throw new Error(`Unexpected Tm: ${tm}`);
    return `20-mer Tm = ${tm.toFixed(1)} °C, GC = 50.0%`;
  });

  runCheck('digest-mass', 'Circular Restriction Digest Mass Conservation', () => {
    const seq = 'A'.repeat(199) + 'GAATTC' + 'C'.repeat(494) + 'GGATCC' + 'T'.repeat(295);
    const frags = simulateDigest(seq, ['EcoRI', 'BamHI'], true);
    const total = frags.reduce((acc, f) => acc + f.size, 0);
    assertEq(frags.length, 2, 'Fragment count');
    assertEq(total, seq.length, 'Fragment length sum must conserve plasmid size');
    return `2 fragments summing to ${total} bp`;
  });

  runCheck('cut-geometry', 'Sticky (5\'/3\') & Blunt Cleavage Geometry', () => {
    const eco = getCutDetails(findRestrictionSites('AAAAGAATTCTTTT', false, RESTRICTION_ENZYMES.filter(e => e.name === 'EcoRI'))[0], 'AAAAGAATTCTTTT', false);
    const pst = getCutDetails(findRestrictionSites('AAAACTGCAGTTTT', false, RESTRICTION_ENZYMES.filter(e => e.name === 'PstI'))[0], 'AAAACTGCAGTTTT', false);
    const rv = getCutDetails(findRestrictionSites('AAAAGATATCTTTT', false, RESTRICTION_ENZYMES.filter(e => e.name === 'EcoRV'))[0], 'AAAAGATATCTTTT', false);
    assertEq(eco.overhangSeqTop, 'AATT', 'EcoRI 5\' overhang');
    assertEq(pst.overhangSeqTop, 'TGCA', 'PstI 3\' overhang');
    assertEq(rv.isBlunt, true, 'EcoRV blunt');
    return "EcoRI (5'-AATT), PstI (3'-TGCA), EcoRV (blunt) verified";
  });

  runCheck('pcr', 'In-Silico PCR Amplicon Round-Trip', () => {
    const template = 'TTTT' + 'GCTAGCTAGCTAGCTAGCTA' + 'A'.repeat(120) + 'CGTACGTACGTACGTACGTA' + 'CCCC';
    const fwd = 'GCTAGCTAGCTAGCTAGCTA';
    const rev = reverseComplement('CGTACGTACGTACGTACGTA');
    const pcr = simulatePcr(template, fwd, rev, false);
    assertEq(pcr.success, true, 'PCR must succeed');
    assertEq(pcr.ampliconLength, 160, 'Expected 160 bp amplicon');
    return `Amplicon = ${pcr.ampliconLength} bp (Ta = ${pcr.annealingTemp} °C)`;
  });

  runCheck('gibson', 'Gibson Isothermal Assembly Junction Seam', () => {
    const ov1 = 'GCTAGCTAGCTAGCTAGCTA';
    const ov2 = 'TCGAATCGAATCGAATCGAAT';
    const vec = { name: 'Vec', sequence: ov2 + 'A'.repeat(80) + ov1, features: [] };
    const ins = { name: 'Ins', sequence: ov1 + 'G'.repeat(60) + ov2, features: [] };
    const res = simulateGibsonAssembly(vec, [ins]);
    assertEq(res.success, true, 'Gibson assembly must succeed');
    assertEq(res.length, 80 + ov1.length + 60 + ov2.length, 'Scarless seam length');
    return `Scarless ${res.length} bp circular assembly verified`;
  });

  runCheck('domestication', 'Golden Gate Silent Domestication Preserves Protein', () => {
    // Coding sequence containing internal BsaI site (GGTCTC = Gly-Leu)
    const cds = 'ATGGCAGGTCTCGCTAGCTGA';
    const origProt = translateDna(cds);
    const dom = domesticateSequenceForGoldenGate(cds, 'BsaI', { isCircular: false, cdsStart: 1, cdsEnd: cds.length, cdsStrand: 1 });
    assertEq(dom.success, true, 'Domestication must remove internal BsaI site');
    assertEq(dom.remainingSites, 0, 'Zero BsaI sites remaining');
    assertEq(translateDna(dom.sequence), origProt, 'Translated protein must be 100% identical');
    return `BsaI removed silently (${origProt} preserved)`;
  });

  runCheck('sdm', 'Site-Directed Mutagenesis Point Edit & Primers', () => {
    const seq = 'A'.repeat(40) + 'TAT' + 'C'.repeat(40);
    const sdm = designSiteDirectedMutagenesis({ name: 'Test', sequence: seq, isCircular: true, features: [] }, {
      mode: 'substitution', method: 'q5', position: 41, newBases: 'CAT'
    });
    assertEq(sdm.success, true, 'SDM must succeed');
    assertEq(sdm.sequence.slice(40, 43), 'CAT', 'Codon mutated TAT -> CAT');
    return `Y→H mutation applied; Fwd/Rev primers (${sdm.primers.forward.length}/${sdm.primers.reverse.length} nt)`;
  });

  runCheck('crispr-sanger', 'CRISPR PAM Detection & Sanger Alignment SNP Calling', () => {
    const ref = 'GCTAGCTAGCTAGCTAGCTAGGCC' + 'ATGAGTAAAGGAGAAGAACTTTTCACTGGAGTTGTCCCAATTCTTGTTGAATTAGATGGTGATGTTAATGGGCACAAATTTTCTGTCAGTGGAGAGGGTGAAGGTGATGCAACATACGGAAAACTTACCCTTAAATTTATTTGCACTACTGGAAAACTACCTGTTCCATGGCCAACACTTGTCACTACTTTC';
    const guides = findCrisprGuides(ref, { nuclease: 'SpCas9', isCircular: false });
    if (guides.length === 0) throw new Error('Expected at least 1 SpCas9 guide');
    const demoRead = generateDemoSangerRead(ref, { length: 120, start0: 20, introduceSnp: true });
    const aln = alignReadToReference(demoRead.sequence, ref, { isCircular: false, qualities: demoRead.qualities });
    assertEq(aln.success, true, 'Sanger alignment must succeed');
    assertEq(aln.variants.length, 1, 'Must pinpoint exact 1 demo SNP');
    return `${guides.length} SpCas9 guides found; Sanger aligned (${aln.identity}% id, 1 SNP pinned)`;
  });

  const totalMs = Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0) * 100) / 100;
  const passedCount = checks.filter(c => c.passed).length;

  return {
    allPassed: passedCount === checks.length,
    passedCount,
    totalCount: checks.length,
    totalMs,
    checks
  };
}
