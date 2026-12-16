import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseGenBank, exportGenBank } from '../js/bio/genbank-parser.js';
import { parseFasta, exportFasta } from '../js/bio/fasta-parser.js';
import { parseSnapGeneDna } from '../js/bio/snapgene-parser.js';

test('Formats - FASTA Import and Export', () => {
  const fastaStr = `>TestSeq 500bp plasmid fragment\nATGCATGCATGC\nGGCCGGCC\n>Seq2\nTTTTAAAA`;
  const records = parseFasta(fastaStr);
  assert.equal(records.length, 2);
  assert.equal(records[0].name, 'TestSeq');
  assert.equal(records[0].sequence, 'ATGCATGCATGCGGCCGGCC');
  assert.equal(records[1].name, 'Seq2');
  assert.equal(records[1].sequence, 'TTTTAAAA');

  const exported = exportFasta('MySeq', 'ATGC');
  assert.ok(exported.includes('>MySeq'));
  assert.ok(exported.includes('ATGC'));
});

test('Formats - GenBank Import and Round-trip Export', () => {
  const sampleGbk = `LOCUS       pHelixDemo              30 bp    DNA     circular SYN 26-OCT-2026
DEFINITION  Helix51 test plasmid
ACCESSION   M12345
FEATURES             Location/Qualifiers
     promoter        1..10
                     /label="TestPromoter"
                     /note="Synthetic promoter"
     CDS             complement(15..30)
                     /label="MarkerGene"
                     /gene="mkr"
ORIGIN
        1 aaaaa ggggg ttttt ccccc aaaaa ccccc
//
`;
  const parsed = parseGenBank(sampleGbk);
  assert.equal(parsed.name, 'pHelixDemo');
  assert.equal(parsed.isCircular, true);
  assert.equal(parsed.sequence.length, 30);
  assert.equal(parsed.features.length, 2);
  assert.equal(parsed.features[0].name, 'TestPromoter');
  assert.equal(parsed.features[0].strand, 1);
  assert.equal(parsed.features[1].name, 'MarkerGene');
  assert.equal(parsed.features[1].strand, -1);

  // Export round trip
  const gbkExport = exportGenBank(parsed);
  assert.ok(gbkExport.includes('LOCUS       pHelixDemo'));
  assert.ok(gbkExport.includes('TestPromoter'));
  assert.ok(gbkExport.includes('ORIGIN'));

  // Re-parse exported string
  const roundTrip = parseGenBank(gbkExport);
  assert.equal(roundTrip.name, parsed.name);
  assert.equal(roundTrip.sequence, parsed.sequence);
  assert.equal(roundTrip.features.length, parsed.features.length);
});

test('Formats - SnapGene .dna Binary Import', () => {
  const samplePath = 'C:\\Program Files\\SnapGene\\sampleData\\Sample project\\1. Annotate and Visualize\\2. Annotate\\2. pUC19 Annotated.dna';
  if (fs.existsSync(samplePath)) {
    const fileBytes = fs.readFileSync(samplePath);
    const plasmid = parseSnapGeneDna(fileBytes);
    assert.ok(plasmid.sequence.length > 2500, `Expected sequence > 2500, got ${plasmid.sequence.length}`);
    assert.equal(plasmid.isCircular, true);
    assert.ok(plasmid.features.length > 0, `Expected parsed features, got ${plasmid.features.length}`);
    const lacZ = plasmid.features.find(f => f.name.includes('lacZ') || f.name.includes('lac'));
    assert.ok(lacZ, 'Should identify lac feature');
  }
});
