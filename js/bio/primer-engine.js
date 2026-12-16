/**
 * Helix51 Primer Design & PCR Simulation Engine
 * Thermodynamic oligo analysis, automated primer generation for target regions,
 * restriction enzyme tail addition, and virtual PCR amplicon simulation.
 */

import {
  cleanDnaSequence,
  reverseComplement,
  calculateGcContent,
  calculateTm,
  calculateMolecularWeight,
  checkGcClamp,
  iupacToRegex
} from './dna-utils.js';

/**
 * Detailed thermodynamic and biochemical evaluation of a primer
 */
export function analyzePrimer(seq) {
  const clean = cleanDnaSequence(seq);
  const length = clean.length;
  if (!length) return null;

  const gc = calculateGcContent(clean);
  const tm = calculateTm(clean);
  const mw = calculateMolecularWeight(clean, false);
  const hasGcClamp = checkGcClamp(clean);

  // Self-dimer risk heuristic (check 3' end 4-5 nt against reverse complement)
  let selfDimerScore = 0;
  if (length >= 6) {
    const tail = clean.slice(-5);
    const revComp = reverseComplement(clean);
    if (revComp.includes(tail)) {
      selfDimerScore = 2; // high risk of primer-dimer
    } else if (revComp.includes(tail.slice(-4))) {
      selfDimerScore = 1; // moderate risk
    }
  }

  // Hairpin risk heuristic (check inverted repeats within oligo)
  let hairpinScore = 0;
  for (let stemLen = 4; stemLen <= 6; stemLen++) {
    for (let i = 0; i <= length - stemLen * 2 - 3; i++) {
      const stem = clean.substring(i, i + stemLen);
      const revStem = reverseComplement(stem);
      const rest = clean.substring(i + stemLen + 3);
      if (rest.includes(revStem)) {
        hairpinScore = 1;
        break;
      }
    }
    if (hairpinScore > 0) break;
  }

  return {
    sequence: clean,
    length,
    gc,
    tm,
    molecularWeight: mw,
    hasGcClamp,
    selfDimerScore,
    hairpinScore,
    warnings: getPrimerWarnings(length, gc, tm, hasGcClamp, selfDimerScore, hairpinScore)
  };
}

function getPrimerWarnings(length, gc, tm, hasGcClamp, selfDimerScore, hairpinScore) {
  const warnings = [];
  if (length < 18) warnings.push('Primer is short (<18 nt), risk of non-specific binding');
  if (length > 30) warnings.push('Primer is long (>30 nt), lower annealing efficiency');
  if (gc < 40) warnings.push('Low GC content (<40%)');
  if (gc > 65) warnings.push('High GC content (>65%)');
  if (tm < 50) warnings.push('Low Tm (<50°C)');
  if (tm > 72) warnings.push('High Tm (>72°C)');
  if (!hasGcClamp) warnings.push('Lacks 3\' GC clamp (lower 3\' priming stability)');
  if (selfDimerScore === 2) warnings.push('High risk of 3\' self-dimer formation');
  if (hairpinScore > 0) warnings.push('Potential internal hairpin formation');
  return warnings;
}

/**
 * Automated Primer Designer for a target feature or coordinate window
 * @param {string} template - template DNA
 * @param {number} targetStart - 1-based start coordinate of region to amplify
 * @param {number} targetEnd - 1-based end coordinate
 * @param {Object} options - { minLen: 18, maxLen: 25, optTm: 60, minTm: 55, maxTm: 65, optGc: 50 }
 */
export function designPrimers(template, targetStart, targetEnd, options = {}) {
  const clean = cleanDnaSequence(template);
  const len = clean.length;
  if (!len || targetStart < 1 || targetEnd > len || targetStart >= targetEnd) {
    return { error: 'Invalid target coordinates for primer design' };
  }

  const minLen = options.minLen || 18;
  const maxLen = options.maxLen || 26;
  const optTm = options.optTm || 60;
  const minTm = options.minTm || 52;
  const maxTm = options.maxTm || 68;

  // Design Forward primer candidate pool (anneals near targetStart, extending rightwards 5'->3')
  const fwdCandidates = [];
  // Scan windows starting at targetStart or slightly upstream
  for (let startOffset = 0; startOffset <= 15; startOffset++) {
    const fwdStart = targetStart - startOffset;
    if (fwdStart < 1) continue;

    for (let l = minLen; l <= maxLen; l++) {
      if (fwdStart - 1 + l > len) continue;
      const primerSeq = clean.substring(fwdStart - 1, fwdStart - 1 + l);
      const analysis = analyzePrimer(primerSeq);
      if (analysis.tm >= minTm && analysis.tm <= maxTm) {
        // Penalty score based on deviation from optTm (60) and optGc (50%)
        const score = Math.abs(analysis.tm - optTm) * 2 +
                      Math.abs(analysis.gc - 50) * 0.5 +
                      (analysis.hasGcClamp ? 0 : 5) +
                      analysis.selfDimerScore * 10;
        fwdCandidates.push({
          type: 'forward',
          start: fwdStart,
          end: fwdStart + l - 1,
          analysis,
          score
        });
      }
    }
  }

  // Design Reverse primer candidate pool (anneals near targetEnd, extending leftwards)
  const revCandidates = [];
  for (let endOffset = 0; endOffset <= 15; endOffset++) {
    const revEnd = targetEnd + endOffset;
    if (revEnd > len) continue;

    for (let l = minLen; l <= maxLen; l++) {
      const revStart = revEnd - l + 1;
      if (revStart < 1) continue;

      // The primer sequence itself is the reverse complement of the top strand
      const topStrandPiece = clean.substring(revStart - 1, revEnd);
      const primerSeq = reverseComplement(topStrandPiece);
      const analysis = analyzePrimer(primerSeq);
      if (analysis.tm >= minTm && analysis.tm <= maxTm) {
        const score = Math.abs(analysis.tm - optTm) * 2 +
                      Math.abs(analysis.gc - 50) * 0.5 +
                      (analysis.hasGcClamp ? 0 : 5) +
                      analysis.selfDimerScore * 10;
        revCandidates.push({
          type: 'reverse',
          start: revStart,
          end: revEnd,
          analysis,
          score
        });
      }
    }
  }

  fwdCandidates.sort((a, b) => a.score - b.score);
  revCandidates.sort((a, b) => a.score - b.score);

  // Pair up candidates and sort by combined score and Tm matching
  const pairs = [];
  const topFwd = fwdCandidates.slice(0, 10);
  const topRev = revCandidates.slice(0, 10);

  for (const f of topFwd) {
    for (const r of topRev) {
      if (f.start >= r.end) continue;
      const tmDiff = Math.abs(f.analysis.tm - r.analysis.tm);
      if (tmDiff > 4.5) continue; // reject primers with mismatched Tm

      const ampliconSize = r.end - f.start + 1;
      const combinedScore = f.score + r.score + tmDiff * 3;

      pairs.push({
        forward: f,
        reverse: r,
        tmDifference: parseFloat(tmDiff.toFixed(1)),
        ampliconSize,
        combinedScore: parseFloat(combinedScore.toFixed(1)),
        recommendedAnnealingTemp: parseFloat((Math.min(f.analysis.tm, r.analysis.tm) - 5).toFixed(1))
      });
    }
  }

  pairs.sort((a, b) => a.combinedScore - b.combinedScore);

  return {
    targetStart,
    targetEnd,
    pairs: pairs.slice(0, 5),
    forwardCandidates: topFwd,
    reverseCandidates: topRev
  };
}

/**
 * Simulate PCR amplification given template and forward/reverse primers
 */
export function simulatePcr(template, forwardPrimer, reversePrimer, isCircular = true) {
  const cleanTemplate = cleanDnaSequence(template);
  const cleanFwd = cleanDnaSequence(forwardPrimer);
  const cleanRev = cleanDnaSequence(reversePrimer);
  const templateLen = cleanTemplate.length;

  if (!templateLen || !cleanFwd.length || !cleanRev.length) {
    return { success: false, error: 'Template and both primers must be specified' };
  }

  // 1. Find annealing site for Forward Primer on template
  // Forward primer matches top strand (or anneals to bottom strand 3'->5')
  // We match the 3' portion (at least 15 nt) to tolerate 5' overhangs/cloning tails!
  const fwdAnnealLen = Math.min(cleanFwd.length, 18);
  const fwdCore = cleanFwd.slice(-fwdAnnealLen);
  const fwdIndex = cleanTemplate.indexOf(fwdCore);

  if (fwdIndex === -1) {
    return { success: false, error: `Forward primer 3' annealing core (${fwdCore}) not found on template` };
  }

  // 2. Find annealing site for Reverse Primer
  // Reverse primer anneals to top strand, so top strand has the reverse complement of reverse primer's 3' end
  const revAnnealLen = Math.min(cleanRev.length, 18);
  const revCore = cleanRev.slice(-revAnnealLen);
  const revCoreTarget = reverseComplement(revCore);
  const revIndex = cleanTemplate.indexOf(revCoreTarget);

  if (revIndex === -1) {
    return { success: false, error: `Reverse primer 3' annealing core (${revCore}) not found on template` };
  }

  // 3' end coordinate of reverse primer on top strand
  const revAnnealEnd = revIndex + revCoreTarget.length; // 1-based would be revAnnealEnd

  // 3. Verify relative orientation and calculate amplicon
  let ampliconDna = '';
  let templateStart = 0;
  let templateEnd = 0;

  if (fwdIndex < revAnnealEnd) {
    // Normal linear arrangement: Fwd ... Rev
    templateStart = fwdIndex;
    templateEnd = revAnnealEnd;
    const templateMiddle = cleanTemplate.substring(fwdIndex + fwdCore.length, revIndex);
    ampliconDna = cleanFwd + templateMiddle + reverseComplement(cleanRev);
  } else if (isCircular) {
    // Circular plasmid amplicon spanning the origin
    templateStart = fwdIndex;
    templateEnd = revAnnealEnd;
    const templatePart1 = cleanTemplate.substring(fwdIndex + fwdCore.length);
    const templatePart2 = cleanTemplate.substring(0, revIndex);
    ampliconDna = cleanFwd + templatePart1 + templatePart2 + reverseComplement(cleanRev);
  } else {
    return { success: false, error: 'Primers are facing away from each other or in reverse orientation on linear template' };
  }

  const fwdAnalysis = analyzePrimer(cleanFwd);
  const revAnalysis = analyzePrimer(cleanRev);
  const ta = Math.min(fwdAnalysis.tm, revAnalysis.tm) - 5;

  return {
    success: true,
    ampliconSequence: ampliconDna,
    ampliconLength: ampliconDna.length,
    gcContent: calculateGcContent(ampliconDna),
    forwardAnnealPos: fwdIndex + 1,
    reverseAnnealPos: revAnnealEnd,
    forwardTm: fwdAnalysis.tm,
    reverseTm: revAnalysis.tm,
    recommendedTa: parseFloat(ta.toFixed(1))
  };
}
