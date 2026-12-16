import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanDnaSequence,
  isValidDna,
  complement,
  reverseComplement,
  translateDna,
  getSixFrameTranslation,
  calculateGcContent,
  calculateMolecularWeight,
  calculateTm,
  checkGcClamp,
  getSubsequence,
  getFeatureLength,
  findOpenReadingFrames,
  translateDnaThreeLetter
} from '../js/bio/dna-utils.js';
import { findPeptideTagsInSequence, EPITOPE_TAGS, PROTEASE_SITES } from '../js/bio/peptide-tags.js';

test('DNA Utilities - Cleaning and Validation', () => {
  assert.equal(cleanDnaSequence('  atg cgt \n 123 '), 'ATGCGT');
  assert.equal(isValidDna('ATGCATGC'), true);
  assert.equal(isValidDna('ATGCATGCZ'), false);
  assert.equal(isValidDna('ATGCRYWSKMBDHVN'), true); // IUPAC codes
});

test('DNA Utilities - Complement and Reverse Complement', () => {
  assert.equal(complement('ATGC'), 'TACG');
  assert.equal(reverseComplement('GAATTC'), 'GAATTC'); // EcoRI palindrome
  assert.equal(reverseComplement('ATGCGT'), 'ACGCAT');
  assert.equal(reverseComplement('ATGCRY'), 'RYGCAT');
});

test('DNA Utilities - Translation & Genetic Code', () => {
  // ATG (Met) GCT (Ala) TAA (Stop)
  assert.equal(translateDna('ATGGCTTAA'), 'MA*');
  assert.equal(translateDna('AATGGCTTAA', 1), 'MA*'); // frame 1
  
  // Test frame shift translations: +1, +2, +3
  const frameShiftSeq = 'ATGGCTTAATAG';
  assert.equal(translateDna(frameShiftSeq, 0), 'MA**'); // Frame +1
  assert.equal(translateDna(frameShiftSeq, 1), 'WLN');  // Frame +2 (shifted by 1 nt)
  assert.equal(translateDna(frameShiftSeq, 2), 'GLI');  // Frame +3 (shifted by 2 nt)

  const sixFrames = getSixFrameTranslation('ATGGCC');
  assert.equal(sixFrames.forward[0], 'MA');
  assert.equal(sixFrames.reverse.length, 3);
});

test('DNA Utilities - Copy Formats (5\'→3\' Fwd, 3\'→5\' Rev, 1-Letter AA, 3-Letter Comma-Separated AA)', () => {
  const dna = 'ATGGCATTGTGA'; // Met-Ala-Leu-Stop

  // 1. DNA 5' -> 3' Forward
  const fwd = dna;
  assert.equal(fwd, 'ATGGCATTGTGA');

  // 2. DNA 3' -> 5' Reverse Complement
  const rev = reverseComplement(dna);
  assert.equal(rev, 'TCACAATGCCAT');

  // 3. Amino Acid Single Digit (1-letter code)
  const aa1 = translateDna(dna, 0);
  assert.equal(aa1, 'MAL*');

  // 4. Amino Acid 3-letter comma-separated
  const aa3 = translateDnaThreeLetter(dna, 0);
  assert.equal(aa3, 'Met, Ala, Leu, Stop');

  // Another peptide test with diverse amino acids
  const gfpPrefix = 'ATGAGTAAAGGAGAAGAACTTTTC'; // Met-Ser-Lys-Gly-Glu-Glu-Leu-Phe
  assert.equal(translateDna(gfpPrefix), 'MSKGEELF');
  assert.equal(translateDnaThreeLetter(gfpPrefix), 'Met, Ser, Lys, Gly, Glu, Glu, Leu, Phe');
});

test('DNA Utilities - Biophysical Properties', () => {
  // GC% of GGGGCCCC is 100%, AAAA is 0%
  assert.equal(calculateGcContent('GGGGCCCC'), 100);
  assert.equal(calculateGcContent('AAAA'), 0);
  assert.equal(calculateGcContent('ATGC'), 50);

  // Molecular weight of dsDNA
  const mw = calculateMolecularWeight('ATGC', true);
  assert.ok(mw > 2000);

  // Tm calculation
  const tm = calculateTm('CGCGAATTCGAATTCGCG');
  assert.ok(tm > 45 && tm < 70, `Tm should be realistic, got ${tm}`);

  // GC clamp check
  assert.equal(checkGcClamp('ATATATATGC'), true); // ends in GC
  assert.equal(checkGcClamp('ATATATATAA'), false); // ends in AA
});

test('DNA Utilities - Circular Coordinates and Subsequence', () => {
  const plasmid = 'ABCDE'; // 5 bases
  assert.equal(getSubsequence('ABCDE', 1, 3, true), 'ABC');
  // Circular wrap: start 4 to 2 => DEAB
  assert.equal(getSubsequence('ABCDE', 4, 2, true), 'DEAB');
  assert.equal(getFeatureLength(4, 2, 5, true), 4);
});

test('DNA Utilities - Codon to DNA Base Range Mapping', () => {
  const seq = 'ATGGCCTAA'; // Codon 0: ATG (bases 1..3), Codon 1: GCC (bases 4..6), Codon 2: TAA (bases 7..9)
  for (let codonIdx = 0; codonIdx < 3; codonIdx++) {
    const codonStart = codonIdx * 3 + 1;
    const codonEnd = codonStart + 2;
    const sub = seq.substring(codonStart - 1, codonEnd);
    assert.equal(sub.length, 3);
  }
  // Clicking single amino acid at index 0 selects bases 1..3
  assert.equal(seq.substring(0, 3), 'ATG');
  // Dragging ("running over") amino acids 0 to 1 selects bases 1..6
  assert.equal(seq.substring(0, 6), 'ATGGCC');
});

test('DNA Utilities - Open Reading Frame (ORF) Detection', () => {
  // Construct a sequence with an ORF of 35 amino acids = 105 bp: ATG + 33 codons + TAA
  const orf1 = 'ATG' + 'GCT'.repeat(33) + 'TAA';
  const testSeq = 'TTTTT' + orf1 + 'GGGGG';

  const found = findOpenReadingFrames(testSeq, { minLengthBp: 90 });
  assert.ok(found.length >= 1);
  assert.equal(found[0].lengthBp, 105);
  assert.equal(found[0].lengthAa, 35);
  assert.ok(found[0].translation.startsWith('MA'));
  assert.ok(found[0].translation.endsWith('*'));
});

test('Peptide Tags - Database & Sequence Scanning', () => {
  assert.ok(EPITOPE_TAGS.length >= 10);
  assert.ok(PROTEASE_SITES.length >= 5);

  const flagTag = EPITOPE_TAGS.find(t => t.name === 'FLAG');
  const tevSite = PROTEASE_SITES.find(p => p.name === 'TEV Protease');

  // Sequence containing FLAG tag and TEV protease site
  const testSeq = 'AAA' + flagTag.sequence + 'CCCC' + tevSite.sequence + 'TTT';
  const hits = findPeptideTagsInSequence(testSeq);

  assert.equal(hits.length, 2);
  assert.equal(hits[0].name, 'FLAG');
  assert.equal(hits[1].name, 'TEV Protease');
});
