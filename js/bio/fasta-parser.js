/**
 * Helix51 FASTA Parser & Serializer
 * Fast multi-record FASTA reader and writer.
 */

import { cleanDnaSequence } from './dna-utils.js';

export function parseFasta(fastaText) {
  if (!fastaText || typeof fastaText !== 'string') {
    throw new Error('FASTA content must be a non-empty string');
  }

  const lines = fastaText.split(/\r?\n/);
  const records = [];
  let currentHeader = '';
  let currentSeq = '';

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('>')) {
      if (currentHeader || currentSeq) {
        records.push({
          header: currentHeader,
          name: currentHeader.split(/\s+/)[0] || 'Sequence',
          sequence: cleanDnaSequence(currentSeq),
          length: cleanDnaSequence(currentSeq).length
        });
      }
      currentHeader = trimmed.substring(1).trim();
      currentSeq = '';
    } else {
      currentSeq += trimmed;
    }
  }

  if (currentHeader || currentSeq) {
    records.push({
      header: currentHeader,
      name: currentHeader.split(/\s+/)[0] || 'Sequence',
      sequence: cleanDnaSequence(currentSeq),
      length: cleanDnaSequence(currentSeq).length
    });
  }

  return records;
}

export function exportFasta(name, sequence) {
  const clean = cleanDnaSequence(sequence);
  let out = `>${name || 'Helix51_Sequence'}\n`;
  for (let i = 0; i < clean.length; i += 60) {
    out += clean.substring(i, i + 60) + '\n';
  }
  return out;
}
