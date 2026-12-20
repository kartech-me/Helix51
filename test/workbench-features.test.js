import { test } from 'node:test';
import assert from 'node:assert/strict';

import { findCrisprGuides, scoreGuideActivity, designGuideOligos } from '../js/bio/crispr-engine.js';
import { parseAb1Buffer, parseFastq, generateDemoSangerRead, alignReadToReference } from '../js/bio/sanger-engine.js';
import { designSiteDirectedMutagenesis, domesticateSequenceForGoldenGate } from '../js/bio/cloning-engine.js';
import { runScientificSelfTest } from '../js/bio/self-test.js';
import { translateDna, reverseComplement } from '../js/bio/dna-utils.js';

/**
 * Helper to construct a minimal valid Applied Biosystems ABIF (.ab1) binary buffer for round-trip testing
 */
function buildTestAb1Buffer(seq, quals, sampleName = 'TestClone1') {
  const tracesLen = seq.length * 4;
  // Directory has 8 entries: FWO_:1, DATA:9..12, PBAS:2, PCON:2, PLOC:2, SMPL:1 -> 9 entries
  const entries = [];
  const dataChunks = [];
  let cursor = 128; // ABIF header is 128 bytes

  const addEntry = (tag, num, elemType, elemSize, count, bytes) => {
    const dataSize = bytes.length;
    let offsetOrInline = 0;
    if (dataSize <= 4) {
      for (let i = 0; i < dataSize; i++) {
        offsetOrInline = (offsetOrInline << 8) | bytes[i];
      }
      offsetOrInline = offsetOrInline << ((4 - dataSize) * 8);
    } else {
      offsetOrInline = cursor;
      dataChunks.push({ offset: cursor, bytes });
      cursor += dataSize;
    }
    entries.push({ tag, num, elemType, elemSize, count, dataSize, offsetOrInline });
  };

  addEntry('FWO_', 1, 2, 1, 4, Array.from('GATC').map(c => c.charCodeAt(0)));
  for (let ch = 0; ch < 4; ch++) {
    const chBytes = [];
    for (let i = 0; i < tracesLen; i++) {
      const val = (i % 4 === ch) ? 900 : 20;
      chBytes.push((val >> 8) & 0xff, val & 0xff);
    }
    addEntry('DATA', 9 + ch, 4, 2, tracesLen, chBytes);
  }
  addEntry('PBAS', 2, 2, 1, seq.length, Array.from(seq).map(c => c.charCodeAt(0)));
  addEntry('PCON', 2, 2, 1, quals.length, quals);
  const plocBytes = [];
  for (let i = 0; i < seq.length; i++) {
    const loc = i * 4 + 2;
    plocBytes.push((loc >> 8) & 0xff, loc & 0xff);
  }
  addEntry('PLOC', 2, 4, 2, seq.length, plocBytes);
  addEntry('SMPL', 1, 18, 1, sampleName.length + 1, [sampleName.length, ...Array.from(sampleName).map(c => c.charCodeAt(0))]);

  const dirOffset = cursor;
  const totalBytes = dirOffset + entries.length * 28;
  const buf = new ArrayBuffer(totalBytes);
  const view = new DataView(buf);

  // Header: 'ABIF', version 101, 'tdir' root entry
  'ABIF'.split('').forEach((c, i) => view.setUint8(i, c.charCodeAt(0)));
  view.setUint16(4, 101, false);
  'tdir'.split('').forEach((c, i) => view.setUint8(6 + i, c.charCodeAt(0)));
  view.setInt32(10, 1, false);
  view.setInt16(14, 1023, false);
  view.setInt16(16, 28, false);
  view.setInt32(18, entries.length, false);
  view.setInt32(22, entries.length * 28, false);
  view.setInt32(26, dirOffset, false);

  // Write data payloads
  for (const chunk of dataChunks) {
    for (let i = 0; i < chunk.bytes.length; i++) {
      view.setUint8(chunk.offset + i, chunk.bytes[i]);
    }
  }

  // Write directory entries
  entries.forEach((e, idx) => {
    const base = dirOffset + idx * 28;
    e.tag.split('').forEach((c, i) => view.setUint8(base + i, c.charCodeAt(0)));
    view.setInt32(base + 4, e.num, false);
    view.setInt16(base + 8, e.elemType, false);
    view.setInt16(base + 10, e.elemSize, false);
    view.setInt32(base + 12, e.count, false);
    view.setInt32(base + 16, e.dataSize, false);
    view.setInt32(base + 20, e.offsetOrInline, false);
  });

  return buf;
}

test('CRISPR Engine - PAM Detection, Scoring, Off-Target Screening & Oligos', () => {
  const spacerGood = 'GCTAGCATGCATCGATCGAG'; // 20 nt, 55% GC, starts & ends with G, no TTTT
  const spacerBad = 'AAAATTTTAAAATTTTAAAA';  // Pol III terminator + low GC
  const seq = 'CCCCCC' + spacerGood + 'AGG' + 'T'.repeat(30) + spacerGood + 'TGG' + 'AAAAAA' + spacerBad + 'CGG' + 'TTTTTT';

  const goodScore = scoreGuideActivity(spacerGood, 'SpCas9');
  const badScore = scoreGuideActivity(spacerBad, 'SpCas9');
  assert.ok(goodScore.score > badScore.score + 20, 'Clean balanced spacer must score much higher than TTTT terminator spacer');
  assert.ok(badScore.warnings.some(w => w.includes('TTTT')));

  const guides = findCrisprGuides(seq, { nuclease: 'SpCas9', isCircular: false });
  const dupHits = guides.filter(g => g.spacer === spacerGood);
  assert.equal(dupHits.length, 2, 'Should detect both occurrences of duplicated SpCas9 target');
  assert.equal(dupHits[0].offTargets.exact, 1, 'Each duplicated spacer must flag 1 exact intra-plasmid off-target');

  // Cloning oligo generation with automatic U6 5'-G rule
  const oligosNoG = designGuideOligos('ACGATCGATCGATCGATCGA', 'BbsI');
  assert.equal(oligosNoG.addedU6G, true);
  assert.equal(oligosNoG.topOligo, 'CACCGACGATCGATCGATCGATCGA');
  assert.equal(oligosNoG.bottomOligo, 'AAAC' + reverseComplement('GACGATCGATCGATCGATCGA'));

  // Cas12a (5'-TTTV PAM, 23 nt spacer)
  const cas12Seq = 'GGGGGGTTTA' + 'GCTAGCTAGCTAGCTAGCTAGCT' + 'CCCCCC';
  const cas12Guides = findCrisprGuides(cas12Seq, { nuclease: 'Cas12a', isCircular: false });
  assert.ok(cas12Guides.some(g => g.pam === 'TTTA' && g.spacer === 'GCTAGCTAGCTAGCTAGCTAGCT'));
});

test('Sanger Engine - Binary ABIF (.ab1) Parser, FASTQ Parser & Auto-Orienting Alignment', () => {
  const testSeq = 'GCTAGCTAGCTAGCTA';
  const testQuals = [42, 44, 45, 46, 48, 50, 50, 49, 47, 45, 44, 43, 40, 38, 35, 32];
  const ab1Buf = buildTestAb1Buffer(testSeq, testQuals, 'pUC19_SeqFwd');

  const parsed = parseAb1Buffer(ab1Buf);
  assert.equal(parsed.format, 'AB1');
  assert.equal(parsed.sampleName, 'pUC19_SeqFwd');
  assert.equal(parsed.sequence, testSeq);
  assert.deepEqual(parsed.qualities, testQuals);
  assert.equal(parsed.traces.A.length, testSeq.length * 4);
  assert.equal(parsed.peakLocations.length, testSeq.length);

  // FASTQ parsing
  const fq = '@read1\nACGTACGTACGT\n+\nIIIIIIIIIIII\n';
  const fqRecs = parseFastq(fq);
  assert.equal(fqRecs.length, 1);
  assert.equal(fqRecs[0].sequence, 'ACGTACGTACGT');
  assert.equal(fqRecs[0].qualities[0], 40); // 'I' = 73 - 33 = 40

  // Alignment with reverse-complement read + SNP detection
  const ref = 'ATGAGTAAAGGAGAAGAACTTTTCACTGGAGTTGTCCCAATTCTTGTTGAATTAGATGGTGATGTTAATGGGCACAAATTTTCTGTCAGTGGAGAGGGTGAAGGTGATGCAACATACGGAAAACTTACCCTTAAATTTATTTGCACTACTGGAAAACTACCTGTTCCATGGCCAACACTTGTCACTACTTTC';
  const revDemo = generateDemoSangerRead(ref, { length: 120, start0: 30, reverse: true, introduceSnp: true });
  const aln = alignReadToReference(revDemo.sequence, ref, { isCircular: false, qualities: revDemo.qualities });

  assert.equal(aln.success, true);
  assert.equal(aln.strand, -1, 'Should auto-detect reverse-complement Sanger read orientation');
  assert.equal(aln.variants.length, 1, 'Should pinpoint the exact 1 SNP');
  assert.equal(aln.variants[0].type, 'SNP');
});

test('Site-Directed Mutagenesis (SDM) - Q5 & QuikChange Substitution, Insertion, Deletion', () => {
  const baseSeq = 'A'.repeat(40) + 'TATGGCTAG' + 'C'.repeat(40);
  const plasmid = {
    name: 'pTest',
    sequence: baseSeq,
    isCircular: true,
    features: [{ id: 'f1', name: 'Gene', type: 'CDS', start: 41, end: 49, strand: 1 }]
  };

  // Q5 Substitution: TAT -> CAT at bp 41
  const sub = designSiteDirectedMutagenesis(plasmid, { mode: 'substitution', method: 'q5', position: 41, newBases: 'CAT' });
  assert.equal(sub.success, true);
  assert.equal(sub.sequence.slice(40, 43), 'CAT');
  assert.equal(sub.length, baseSeq.length);
  assert.ok(sub.primers.forward.sequence.startsWith('CAT'));

  // Insertion: add 6 bp (GAATTC) at bp 41
  const ins = designSiteDirectedMutagenesis(plasmid, { mode: 'insertion', method: 'q5', position: 41, newBases: 'GAATTC' });
  assert.equal(ins.success, true);
  assert.equal(ins.length, baseSeq.length + 6);
  assert.equal(ins.sequence.slice(40, 46), 'GAATTC');

  // QuikChange Deletion: delete 3 bp at bp 41
  const del = designSiteDirectedMutagenesis(plasmid, { mode: 'deletion', method: 'quikchange', position: 41, deleteLength: 3 });
  assert.equal(del.success, true);
  assert.equal(del.length, baseSeq.length - 3);
  assert.equal(del.primers.reverse.sequence, reverseComplement(del.primers.forward.sequence));
});

test('Golden Gate Domestication - Silent Synonymous Removal Preserves Translated Protein', () => {
  // Forward-strand CDS with 2 internal BsaI sites (GGTCTC on + and GAGACC on -)
  const fwdCds = 'ATGGCAGGTCTCGCTGAGACCTGA';
  const origProt = translateDna(fwdCds);
  const domFwd = domesticateSequenceForGoldenGate(fwdCds, 'BsaI', {
    isCircular: false, cdsStart: 1, cdsEnd: fwdCds.length, cdsStrand: 1
  });

  assert.equal(domFwd.success, true);
  assert.equal(domFwd.sitesRemoved, 2);
  assert.equal(domFwd.remainingSites, 0);
  assert.equal(translateDna(domFwd.sequence), origProt, 'Forward CDS amino acid sequence must be 100% preserved');
  assert.ok(domFwd.edits.every(e => e.isSilent), 'Every CDS edit should be synonymous/silent');

  // Reverse-strand CDS test
  const revCds = reverseComplement(fwdCds);
  const domRev = domesticateSequenceForGoldenGate(revCds, 'BsaI', {
    isCircular: false, cdsStart: 1, cdsEnd: revCds.length, cdsStrand: -1
  });
  assert.equal(domRev.success, true);
  assert.equal(domRev.remainingSites, 0);
  assert.equal(translateDna(reverseComplement(domRev.sequence)), origProt, 'Reverse CDS amino acid sequence must be 100% preserved');
});

test('In-App Scientific Self-Test Suite - All 10 Invariants Pass', () => {
  const report = runScientificSelfTest();
  assert.equal(report.allPassed, true, `Failed checks: ${report.checks.filter(c => !c.passed).map(c => c.name + ': ' + c.detail).join('; ')}`);
  assert.equal(report.passedCount, 10);
});
