/**
 * Helix51 Sanger Sequencing, ABIF (.ab1) Chromatogram & Pairwise Alignment Engine
 * Original clean-room binary ABIF parser (following the published Applied Biosystems ABIF v1.x spec),
 * FASTQ parser, synthetic demo trace generator, and auto-orienting local alignment with SNP/indel detection.
 */

import { cleanDnaSequence, reverseComplement } from './dna-utils.js';

/**
 * Parse a binary Applied Biosystems ABIF (.ab1) chromatogram file from an ArrayBuffer.
 * Extracts base calls (PBAS), Phred quality scores (PCON), peak locations (PLOC),
 * dye channel order (FWO_), and 4 processed fluorescence traces (DATA 9–12).
 */
export function parseAb1Buffer(arrayBuffer) {
  if (!arrayBuffer || arrayBuffer.byteLength < 128) {
    throw new Error('File is too small to be a valid ABIF (.ab1) chromatogram.');
  }

  const view = new DataView(arrayBuffer);
  const magic = readAscii(view, 0, 4);
  if (magic !== 'ABIF') {
    throw new Error(`Invalid ABIF signature "${magic}". Expected "ABIF".`);
  }

  const version = view.getUint16(4, false);
  // Root directory entry ("tdir") starts at byte 6
  const numElements = view.getInt32(18, false);
  const dataOffset = view.getInt32(26, false);

  if (numElements <= 0 || dataOffset < 0 || dataOffset + numElements * 28 > arrayBuffer.byteLength) {
    throw new Error('Corrupted ABIF directory table.');
  }

  // Index directory entries by "TAG:NUM"
  const dir = new Map();
  for (let i = 0; i < numElements; i++) {
    const base = dataOffset + i * 28;
    const tag = readAscii(view, base, 4);
    const number = view.getInt32(base + 4, false);
    const elementType = view.getInt16(base + 8, false);
    const elementSize = view.getInt16(base + 10, false);
    const count = view.getInt32(base + 12, false);
    const dataSize = view.getInt32(base + 16, false);
    const offsetOrInline = view.getInt32(base + 20, false);

    dir.set(`${tag}:${number}`, {
      tag,
      number,
      elementType,
      elementSize,
      count,
      dataSize,
      offset: dataSize <= 4 ? base + 20 : offsetOrInline
    });
  }

  const readBytes = (entry) => {
    if (!entry || entry.offset < 0 || entry.offset + entry.dataSize > arrayBuffer.byteLength) return [];
    const arr = [];
    for (let i = 0; i < entry.count; i++) {
      arr.push(view.getUint8(entry.offset + i));
    }
    return arr;
  };

  const readInt16Array = (entry) => {
    if (!entry || entry.offset < 0 || entry.offset + entry.count * 2 > arrayBuffer.byteLength) return [];
    const arr = new Array(entry.count);
    for (let i = 0; i < entry.count; i++) {
      arr[i] = view.getInt16(entry.offset + i * 2, false);
    }
    return arr;
  };

  const readPString = (entry) => {
    if (!entry || entry.offset < 0 || entry.offset >= arrayBuffer.byteLength) return '';
    const len = view.getUint8(entry.offset);
    return readAscii(view, entry.offset + 1, Math.min(len, entry.dataSize - 1));
  };

  // Channel order (FWO_1), defaults to standard GATC
  const fwoEntry = dir.get('FWO_:1');
  const channelOrder = fwoEntry ? readAscii(view, fwoEntry.offset, 4) : 'GATC';

  // Processed trace channels DATA9..DATA12 (fallback to raw DATA1..DATA4)
  const traces = { A: [], C: [], G: [], T: [] };
  const useProcessed = dir.has('DATA:9') && dir.has('DATA:10') && dir.has('DATA:11') && dir.has('DATA:12');
  const baseDataNum = useProcessed ? 9 : 1;

  for (let ch = 0; ch < 4; ch++) {
    const baseLetter = channelOrder[ch] || 'GATC'[ch];
    const entry = dir.get(`DATA:${baseDataNum + ch}`);
    traces[baseLetter] = readInt16Array(entry);
  }

  // Base calls (PBAS2 = edited/user calls, fallback PBAS1 = basecaller)
  const pbasEntry = dir.get('PBAS:2') || dir.get('PBAS:1');
  const sequence = pbasEntry ? cleanDnaSequence(readAscii(view, pbasEntry.offset, pbasEntry.count)) : '';

  // Phred quality scores (PCON2 or PCON1)
  const pconEntry = dir.get('PCON:2') || dir.get('PCON:1');
  const qualities = pconEntry ? readBytes(pconEntry) : new Array(sequence.length).fill(35);

  // Peak positions (PLOC2 or PLOC1)
  const plocEntry = dir.get('PLOC:2') || dir.get('PLOC:1');
  const peakLocations = plocEntry ? readInt16Array(plocEntry) : [];

  // Sample name
  const smplEntry = dir.get('SMPL:1');
  const sampleName = smplEntry ? readPString(smplEntry) : 'Sanger_Read';

  const meanQuality = qualities.length
    ? Math.round((qualities.reduce((s, q) => s + q, 0) / qualities.length) * 10) / 10
    : 0;

  return {
    format: 'AB1',
    version,
    sampleName: sampleName || 'Sanger_Read',
    sequence,
    qualities,
    meanQuality,
    peakLocations,
    channelOrder,
    traces
  };
}

function readAscii(view, offset, length) {
  let out = '';
  const max = Math.min(view.byteLength, offset + length);
  for (let i = offset; i < max; i++) {
    out += String.fromCharCode(view.getUint8(i));
  }
  return out;
}

/**
 * Parse a standard FASTQ text file (Phred+33 ASCII quality encoding)
 */
export function parseFastq(text) {
  const lines = (text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const records = [];

  for (let i = 0; i + 3 < lines.length; i += 4) {
    if (!lines[i].startsWith('@')) continue;
    const name = lines[i].slice(1).split(/\s+/)[0] || `Read_${records.length + 1}`;
    const sequence = cleanDnaSequence(lines[i + 1]);
    const qualLine = lines[i + 3];
    const qualities = [];
    for (let j = 0; j < sequence.length; j++) {
      const code = j < qualLine.length ? qualLine.charCodeAt(j) - 33 : 30;
      qualities.push(Math.max(0, Math.min(60, code)));
    }
    const meanQuality = qualities.length
      ? Math.round((qualities.reduce((s, q) => s + q, 0) / qualities.length) * 10) / 10
      : 0;

    records.push({
      format: 'FASTQ',
      sampleName: name,
      sequence,
      qualities,
      meanQuality,
      peakLocations: [],
      traces: null
    });
  }
  return records;
}

/**
 * Synthesize a realistic demo Sanger chromatogram trace from the active plasmid
 * (optionally introducing a demonstration point SNP so users can explore the trace viewer
 * and mismatch alignment immediately without needing an external .ab1 file).
 */
export function generateDemoSangerRead(referenceSeq, options = {}) {
  const cleanRef = cleanDnaSequence(referenceSeq);
  const readLen = Math.min(options.length || 140, cleanRef.length);
  const start0 = Math.max(0, Math.min(cleanRef.length - readLen, options.start0 ?? Math.floor(cleanRef.length * 0.15)));
  const isReverse = Boolean(options.reverse);

  let rawSeq = cleanRef.slice(start0, start0 + readLen);
  const snpIdx = options.introduceSnp !== false && readLen >= 60 ? Math.floor(readLen * 0.45) : -1;

  if (snpIdx >= 0) {
    const orig = rawSeq[snpIdx];
    const subMap = { A: 'G', G: 'A', C: 'T', T: 'C' };
    rawSeq = rawSeq.slice(0, snpIdx) + (subMap[orig] || 'G') + rawSeq.slice(snpIdx + 1);
  }

  const readSeq = isReverse ? reverseComplement(rawSeq) : rawSeq;
  const step = 12;
  const traceLen = readSeq.length * step + 20;
  const traces = {
    A: new Array(traceLen).fill(18),
    C: new Array(traceLen).fill(18),
    G: new Array(traceLen).fill(18),
    T: new Array(traceLen).fill(18)
  };
  const peakLocations = [];
  const qualities = [];

  for (let i = 0; i < readSeq.length; i++) {
    const center = 10 + i * step;
    peakLocations.push(center);
    // Realistic Phred quality curve: slightly lower at ends, Q45-Q55 in middle
    const edgeDist = Math.min(i, readSeq.length - 1 - i);
    const q = edgeDist < 8 ? 22 + edgeDist * 3 : (i === snpIdx ? 46 : 48 + (i % 7));
    qualities.push(q);

    const base = readSeq[i];
    const peakHeight = edgeDist < 8 ? 650 + edgeDist * 65 : 1050 + ((i * 73) % 280);
    const sigma = 2.6;

    for (let dx = -9; dx <= 9; dx++) {
      const x = center + dx;
      if (x < 0 || x >= traceLen) continue;
      const val = Math.round(peakHeight * Math.exp(-(dx * dx) / (2 * sigma * sigma)));
      if (traces[base]) traces[base][x] += val;
    }
  }

  const meanQuality = qualities.length
    ? Math.round((qualities.reduce((s, q) => s + q, 0) / qualities.length) * 10) / 10
    : 0;

  return {
    format: 'AB1 (Demo)',
    sampleName: `Demo_Sanger_${isReverse ? 'Rev' : 'Fwd'}_Read`,
    sequence: readSeq,
    qualities,
    meanQuality,
    peakLocations,
    channelOrder: 'GATC',
    traces
  };
}

/**
 * Align a Sanger/FASTQ read against a reference plasmid using seed-anchored banded Smith-Waterman
 * local alignment, automatically selecting the best orientation (Forward + or Reverse-Complement -).
 */
export function alignReadToReference(readSeq, referenceSeq, options = {}) {
  const cleanRead = cleanDnaSequence(readSeq);
  const cleanRef = cleanDnaSequence(referenceSeq);
  const isCircular = options.isCircular !== false;
  const qualities = options.qualities || [];

  if (cleanRead.length < 10 || cleanRef.length < 10) {
    return { success: false, error: 'Read and reference sequences must be at least 10 bp.' };
  }

  const refLen = cleanRef.length;
  const searchRef = isCircular ? cleanRef + cleanRef.slice(0, Math.min(refLen, cleanRead.length + 50)) : cleanRef;

  const fwdAlign = alignSingleOrientation(cleanRead, searchRef, refLen, 1, qualities);
  const revRead = reverseComplement(cleanRead);
  const revQuals = [...qualities].reverse();
  const revAlign = alignSingleOrientation(revRead, searchRef, refLen, -1, revQuals);

  const best = revAlign.score > fwdAlign.score ? revAlign : fwdAlign;
  if (best.score <= 0 || best.alignedLength < 10) {
    return { success: false, error: 'No significant alignment found between read and active plasmid.' };
  }

  return {
    success: true,
    ...best
  };
}

/**
 * Seed-anchored local Smith-Waterman alignment on a focused reference window for high speed & accuracy
 */
function alignSingleOrientation(query, searchRef, refLen, strand, qualities) {
  const qLen = query.length;
  const rLen = searchRef.length;

  // 1. Seed lookup (10-mer exact hits) to locate the candidate reference window in O(N)
  const k = Math.min(10, Math.max(6, Math.floor(qLen / 4)));
  const diagVotes = new Map();
  const step = Math.max(1, Math.floor(qLen / 40));

  for (let qi = 0; qi <= qLen - k; qi += step) {
    const seed = query.slice(qi, qi + k);
    let pos = searchRef.indexOf(seed);
    while (pos !== -1) {
      const diag = Math.round((pos - qi) / 16) * 16;
      diagVotes.set(diag, (diagVotes.get(diag) || 0) + 1);
      pos = searchRef.indexOf(seed, pos + 1);
    }
  }

  let bestDiag = null;
  let maxVotes = 0;
  for (const [diag, votes] of diagVotes.entries()) {
    if (votes > maxVotes) {
      maxVotes = votes;
      bestDiag = diag;
    }
  }

  // Define reference window around best diagonal (or full ref if short)
  let winStart = 0;
  let winEnd = rLen;
  if (bestDiag !== null) {
    const pad = Math.max(40, Math.floor(qLen * 0.2));
    winStart = Math.max(0, bestDiag - pad);
    winEnd = Math.min(rLen, bestDiag + qLen + pad);
  } else if (rLen > 2500) {
    // No seed hits at all on large plasmid
    return { score: 0, alignedLength: 0, strand };
  }

  const refSub = searchRef.slice(winStart, winEnd);
  const m = qLen;
  const n = refSub.length;

  // 2. Local Smith-Waterman DP
  const MATCH = 2;
  const MISMATCH = -3;
  const GAP = -4;

  const cols = n + 1;
  const H = new Int32Array((m + 1) * cols);
  const trace = new Uint8Array((m + 1) * cols); // 0=stop, 1=diag, 2=up(ins in query), 3=left(del in query)

  let bestScore = 0;
  let bestI = 0;
  let bestJ = 0;

  for (let i = 1; i <= m; i++) {
    const qiChar = query[i - 1];
    const rowOff = i * cols;
    const prevOff = (i - 1) * cols;
    for (let j = 1; j <= n; j++) {
      const diagScore = H[prevOff + (j - 1)] + (qiChar === refSub[j - 1] ? MATCH : MISMATCH);
      const upScore = H[prevOff + j] + GAP;
      const leftScore = H[rowOff + (j - 1)] + GAP;

      let best = 0;
      let dir = 0;
      if (diagScore > best) { best = diagScore; dir = 1; }
      if (upScore > best) { best = upScore; dir = 2; }
      if (leftScore > best) { best = leftScore; dir = 3; }

      H[rowOff + j] = best;
      trace[rowOff + j] = dir;

      if (best > bestScore) {
        bestScore = best;
        bestI = i;
        bestJ = j;
      }
    }
  }

  if (bestScore === 0) {
    return { score: 0, alignedLength: 0, strand };
  }

  // 3. Traceback
  const alignedRef = [];
  const alignedQuery = [];
  const matchLine = [];
  const variants = [];

  let i = bestI;
  let j = bestJ;
  let matches = 0;

  while (i > 0 && j > 0) {
    const dir = trace[i * cols + j];
    if (dir === 0) break;

    const rawRefPos0 = winStart + (j - 1);
    const refCoord1 = (rawRefPos0 % refLen) + 1;
    const qBase = query[i - 1];
    const rBase = refSub[j - 1];
    const qQual = qualities[i - 1] ?? null;

    if (dir === 1) {
      alignedRef.push(rBase);
      alignedQuery.push(qBase);
      if (rBase === qBase) {
        matchLine.push('|');
        matches++;
      } else {
        matchLine.push('✕');
        variants.push({
          type: 'SNP',
          refPos: refCoord1,
          readPos: i,
          refBase: rBase,
          readBase: qBase,
          quality: qQual
        });
      }
      i--;
      j--;
    } else if (dir === 2) {
      // Insertion in read relative to reference
      alignedRef.push('-');
      alignedQuery.push(qBase);
      matchLine.push('+');
      variants.push({
        type: 'Insertion',
        refPos: ((winStart + j) % refLen) + 1,
        readPos: i,
        refBase: '-',
        readBase: qBase,
        quality: qQual
      });
      i--;
    } else {
      // Deletion in read relative to reference
      alignedRef.push(rBase);
      alignedQuery.push('-');
      matchLine.push('-');
      variants.push({
        type: 'Deletion',
        refPos: refCoord1,
        readPos: i,
        refBase: rBase,
        readBase: '-',
        quality: null
      });
      j--;
    }
  }

  alignedRef.reverse();
  alignedQuery.reverse();
  matchLine.reverse();
  variants.reverse();

  const refStart1 = ((winStart + j) % refLen) + 1;
  const refEnd1 = ((winStart + bestJ - 1) % refLen) + 1;
  const alignedLength = alignedRef.length;
  const identity = alignedLength > 0 ? Math.round((matches / alignedLength) * 1000) / 10 : 0;

  return {
    score: bestScore,
    strand,
    orientation: strand === 1 ? 'Forward (+)' : 'Reverse Complement (−)',
    refStart: refStart1,
    refEnd: refEnd1,
    readStart: i + 1,
    readEnd: bestI,
    alignedLength,
    matches,
    identity,
    alignedRef: alignedRef.join(''),
    alignedQuery: alignedQuery.join(''),
    matchLine: matchLine.join(''),
    variants
  };
}
