/**
 * Helix51 CRISPR gRNA Design & Off-Target Analysis Engine
 * Original clean-room implementation supporting SpCas9, SpCas9-NG, SaCas9, and Cas12a (Cpf1).
 * Performs PAM scanning, heuristic on-target activity scoring, intra-plasmid off-target screening,
 * and ready-to-order cloning oligonucleotide generation.
 */

import { cleanDnaSequence, reverseComplement, calculateGcContent, iupacToRegex } from './dna-utils.js';

export const CRISPR_NUCLEASES = {
  SpCas9: {
    id: 'SpCas9',
    name: 'SpCas9 (Streptococcus pyogenes)',
    pam: 'NGG',
    pamSide: '3prime',      // PAM located immediately 3' of spacer
    spacerLen: 20,
    cutOffsetFromPam: -3,   // blunt DSB 3 bp upstream of PAM
    overhangPreset: 'BbsI'
  },
  'SpCas9-NG': {
    id: 'SpCas9-NG',
    name: 'SpCas9-NG / xCas9 (Relaxed PAM)',
    pam: 'NG',
    pamSide: '3prime',
    spacerLen: 20,
    cutOffsetFromPam: -3,
    overhangPreset: 'BbsI'
  },
  SaCas9: {
    id: 'SaCas9',
    name: 'SaCas9 (Staphylococcus aureus)',
    pam: 'NNGRRT',
    pamSide: '3prime',
    spacerLen: 21,
    cutOffsetFromPam: -3,
    overhangPreset: 'BsaI'
  },
  Cas12a: {
    id: 'Cas12a',
    name: 'Cas12a / LbCpf1 (Staggered 5\' Cut)',
    pam: 'TTTV',
    pamSide: '5prime',      // PAM located immediately 5' of spacer
    spacerLen: 23,
    cutOffsetFromPam: 18,   // staggered cut 18/23 bp downstream of PAM
    overhangPreset: 'Cas12a'
  }
};

export const OLIGO_CLONING_PRESETS = {
  BbsI: {
    label: 'pSpCas9(BB) / PX459 (BbsI — CACC / AAAC)',
    topPrefix: 'CACC',
    bottomPrefix: 'AAAC',
    prependGForU6: true
  },
  BsmBI: {
    label: 'lentiCRISPR v2 / pLentiGuide (BsmBI — CACC / AAAC)',
    topPrefix: 'CACC',
    bottomPrefix: 'AAAC',
    prependGForU6: true
  },
  BsaI: {
    label: 'pX601 SaCas9 (BsaI — CACC / AAAC)',
    topPrefix: 'CACC',
    bottomPrefix: 'AAAC',
    prependGForU6: true
  },
  Cas12a: {
    label: 'Cas12a Direct Repeat (BsmBI — AGAT / AAAA)',
    topPrefix: 'AGAT',
    bottomPrefix: 'AAAA',
    prependGForU6: false
  }
};

/**
 * Score a candidate gRNA spacer (0–100) using transparent biophysical heuristics:
 * - Optimal GC content (40%–65%)
 * - Absence of Pol III U6 transcription terminator (TTTT)
 * - Absence of long homopolymers (AAAA, CCCC, GGGG)
 * - PAM-proximal seed region balance and favorable terminal guanine for SpCas9
 * - Low internal self-complementarity (hairpin avoidance)
 */
export function scoreGuideActivity(spacer, nucleaseId = 'SpCas9') {
  const s = cleanDnaSequence(spacer);
  const len = s.length;
  if (!len) return { score: 0, gc: 0, warnings: ['Empty spacer'] };

  const gc = calculateGcContent(s);
  let score = 72;
  const warnings = [];

  // 1. GC Content scoring (ideal window: 40% - 65%)
  if (gc >= 45 && gc <= 60) {
    score += 14;
  } else if (gc >= 40 && gc <= 65) {
    score += 8;
  } else if (gc >= 30 && gc <= 75) {
    score -= 8;
    warnings.push(`Suboptimal GC (${gc.toFixed(0)}%)`);
  } else {
    score -= 24;
    warnings.push(`Extreme GC (${gc.toFixed(0)}%)`);
  }

  // 2. Pol III terminator check (4+ consecutive Ts terminate U6/H1 transcription)
  if (/TTTT/.test(s)) {
    score -= 28;
    warnings.push('Contains Pol III terminator (TTTT)');
  }

  // 3. Homopolymer stretches (4+ identical bases hurt synthesis & binding)
  if (/(AAAA|CCCC|GGGG)/.test(s)) {
    score -= 10;
    warnings.push('Homopolymer run (≥4 identical bases)');
  }

  // 4. Seed region check (PAM-proximal 8 nt)
  const is5PrimePam = nucleaseId === 'Cas12a';
  const seed = is5PrimePam ? s.slice(0, 8) : s.slice(-8);
  const seedGc = calculateGcContent(seed);
  if (seedGc >= 37 && seedGc <= 65) {
    score += 6;
  } else if (seedGc < 25 || seedGc > 85) {
    score -= 8;
    warnings.push('Unbalanced PAM-proximal seed GC');
  }

  // 5. Favorable nucleotide preferences at Cas9 PAM-proximal position 20
  if (!is5PrimePam && len >= 20) {
    const pos20 = s[len - 1];
    if (pos20 === 'G') score += 6;
    else if (pos20 === 'C') score += 2;
    else if (pos20 === 'T') score -= 4;
  }

  // 6. Internal hairpin / self-complementarity check (any 6-mer matching its revcomp inside spacer)
  let hasHairpin = false;
  for (let i = 0; i <= len - 12; i++) {
    const kmer = s.slice(i, i + 6);
    const rc = reverseComplement(kmer);
    if (s.indexOf(rc, i + 6) !== -1) {
      hasHairpin = true;
      break;
    }
  }
  if (hasHairpin) {
    score -= 12;
    warnings.push('Potential internal hairpin');
  }

  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  return { score: clamped, gc: Math.round(gc * 10) / 10, warnings };
}

/**
 * Count Hamming mismatches between two equal-length uppercase DNA strings
 */
function hammingDistance(a, b, maxLimit = 4) {
  let mm = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) {
      mm++;
      if (mm > maxLimit) return mm;
    }
  }
  return mm;
}

/**
 * Generate ready-to-order top & bottom cloning oligonucleotides for a spacer
 */
export function designGuideOligos(spacer, presetId = 'BbsI') {
  const cleanSpacer = cleanDnaSequence(spacer);
  const preset = OLIGO_CLONING_PRESETS[presetId] || OLIGO_CLONING_PRESETS.BbsI;

  let coreTop = cleanSpacer;
  let addedU6G = false;
  if (preset.prependGForU6 && !coreTop.startsWith('G')) {
    coreTop = 'G' + coreTop;
    addedU6G = true;
  }

  const topOligo = preset.topPrefix + coreTop;
  const bottomOligo = preset.bottomPrefix + reverseComplement(coreTop);

  return {
    presetId,
    presetLabel: preset.label,
    topOligo,
    bottomOligo,
    addedU6G,
    topLength: topOligo.length,
    bottomLength: bottomOligo.length
  };
}

/**
 * Scan DNA sequence for CRISPR gRNA candidates with activity & intra-plasmid off-target scoring.
 *
 * @param {string} sequence - Target plasmid or DNA sequence
 * @param {Object} options - { nuclease, regionStart, regionEnd, isCircular, maxResults, minScore }
 * @returns {Array<Object>} Ranked gRNA candidates
 */
export function findCrisprGuides(sequence, options = {}) {
  const clean = cleanDnaSequence(sequence);
  const len = clean.length;
  if (len < 25) return [];

  const nucleaseId = options.nuclease || 'SpCas9';
  const nuc = CRISPR_NUCLEASES[nucleaseId] || CRISPR_NUCLEASES.SpCas9;
  const isCircular = options.isCircular !== false;
  const regionStart = Math.max(1, options.regionStart || 1);
  const regionEnd = Math.min(len, options.regionEnd || len);
  const minScore = typeof options.minScore === 'number' ? options.minScore : 0;
  const maxResults = options.maxResults || 100;

  const pamLen = nuc.pam.length;
  const spacerLen = nuc.spacerLen;
  const totalSiteLen = spacerLen + pamLen;
  const pamRegex = iupacToRegex(nuc.pam);

  const wrapIdx = (idx0) => ((idx0 % len) + len) % len;
  const getSlice = (start0, count) => {
    let out = '';
    for (let i = 0; i < count; i++) {
      const idx = start0 + i;
      if (!isCircular && (idx < 0 || idx >= len)) return null;
      out += clean[wrapIdx(idx)];
    }
    return out;
  };

  // Collect ALL PAM-adjacent spacers across the entire plasmid (for off-target screening)
  const allCandidates = [];

  // Helper to scan one strand (strandSeq is forward or revcomp)
  const scanStrand = (strand) => {
    const seqToScan = strand === 1 ? clean : reverseComplement(clean);
    const extended = isCircular ? seqToScan + seqToScan.slice(0, totalSiteLen) : seqToScan;

    pamRegex.lastIndex = 0;
    let match;
    while ((match = pamRegex.exec(extended)) !== null) {
      const pamStart0 = match.index;
      // Avoid duplicate wrap-around detections past original length
      if (pamStart0 >= len) break;

      // Advance regex by 1 so overlapping PAMs (like NGG in GGGG) are ALL found!
      pamRegex.lastIndex = pamStart0 + 1;

      const spacerStart0 = nuc.pamSide === '3prime' ? pamStart0 - spacerLen : pamStart0 + pamLen;
      if (!isCircular && (spacerStart0 < 0 || spacerStart0 + spacerLen > len)) continue;

      let spacer = '';
      for (let i = 0; i < spacerLen; i++) {
        const idx = ((spacerStart0 + i) % len + len) % len;
        spacer += seqToScan[idx];
      }
      if (/[^ACGT]/.test(spacer)) continue;

      // Map back to 1-based forward-strand plasmid coordinates
      let startBp, endBp, cutPosBp;
      if (strand === 1) {
        startBp = wrapIdx(spacerStart0) + 1;
        endBp = wrapIdx(spacerStart0 + spacerLen - 1) + 1;
        const cutIdx0 = nuc.pamSide === '3prime'
          ? pamStart0 + nuc.cutOffsetFromPam
          : pamStart0 + pamLen + nuc.cutOffsetFromPam;
        cutPosBp = wrapIdx(cutIdx0) + 1;
      } else {
        // On reverse strand, index k in revcomp corresponds to forward index (len - 1 - k)
        const fwdRight0 = wrapIdx(len - 1 - spacerStart0);
        const fwdLeft0 = wrapIdx(len - 1 - (spacerStart0 + spacerLen - 1));
        startBp = fwdLeft0 + 1;
        endBp = fwdRight0 + 1;
        const revCutIdx0 = nuc.pamSide === '3prime'
          ? pamStart0 + nuc.cutOffsetFromPam
          : pamStart0 + pamLen + nuc.cutOffsetFromPam;
        cutPosBp = wrapIdx(len - 1 - revCutIdx0) + 1;
      }

      allCandidates.push({
        spacer,
        pam: match[0],
        strand,
        start: startBp,
        end: endBp,
        cutPosition: cutPosBp,
        nuclease: nuc.id
      });
    }
  };

  scanStrand(1);
  scanStrand(-1);

  // Filter candidates inside requested region
  const inRegion = allCandidates.filter(c => {
    if (regionStart <= regionEnd) {
      return c.cutPosition >= regionStart && c.cutPosition <= regionEnd;
    }
    return c.cutPosition >= regionStart || c.cutPosition <= regionEnd;
  });

  // Score on-target activity and intra-plasmid off-target hits (0..3 mismatches)
  const scored = [];
  for (const cand of inRegion) {
    const { score: onTargetScore, gc, warnings } = scoreGuideActivity(cand.spacer, nuc.id);

    let offExact = 0;
    let off1to2 = 0;
    let off3 = 0;
    for (const other of allCandidates) {
      if (other === cand) continue;
      const mm = hammingDistance(cand.spacer, other.spacer, 3);
      if (mm === 0) offExact++;
      else if (mm <= 2) off1to2++;
      else if (mm === 3) off3++;
    }

    const specificityPenalty = offExact * 45 + off1to2 * 20 + off3 * 6;
    const specificityScore = Math.max(0, Math.min(100, 100 - specificityPenalty));
    const combinedScore = Math.round(onTargetScore * 0.65 + specificityScore * 0.35);

    if (onTargetScore < minScore) continue;

    const oligos = designGuideOligos(cand.spacer, nuc.overhangPreset);

    scored.push({
      ...cand,
      gc,
      onTargetScore,
      specificityScore,
      combinedScore,
      offTargets: {
        exact: offExact,
        mm1to2: off1to2,
        mm3: off3,
        total: offExact + off1to2 + off3
      },
      warnings,
      oligos
    });
  }

  // Sort by combined score descending, then on-target score
  scored.sort((a, b) => b.combinedScore - a.combinedScore || b.onTargetScore - a.onTargetScore);
  return scored.slice(0, maxResults);
}
