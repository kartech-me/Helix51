/**
 * Helix51 Restriction Enzyme Database & Digestion Engine
 * Comprehensive commercial enzyme library with recognition patterns,
 * cleavage offset calculations, overhang detection, and fragment generation.
 */

import { cleanDnaSequence, iupacToRegex, complement } from './dna-utils.js';

export const RESTRICTION_ENZYMES = [
  // Common 6-cutters and cloning workhorses
  { name: 'EcoRI', site: 'GAATTC', cutTop: 1, cutBottom: 5, overhang: "5'", type: 'Type II', methylation: 'No' },
  { name: 'BamHI', site: 'GGATCC', cutTop: 1, cutBottom: 5, overhang: "5'", type: 'Type II', methylation: 'No' },
  { name: 'HindIII', site: 'AAGCTT', cutTop: 1, cutBottom: 5, overhang: "5'", type: 'Type II', methylation: 'No' },
  { name: 'XhoI', site: 'CTCGAG', cutTop: 1, cutBottom: 5, overhang: "5'", type: 'Type II', methylation: 'No' },
  { name: 'NotI', site: 'GCGGCCGC', cutTop: 2, cutBottom: 6, overhang: "5'", type: 'Type II (8-cutter)', methylation: 'No' },
  { name: 'PstI', site: 'CTGCAG', cutTop: 5, cutBottom: 1, overhang: "3'", type: 'Type II', methylation: 'No' },
  { name: 'SalI', site: 'GTCGAC', cutTop: 1, cutBottom: 5, overhang: "5'", type: 'Type II', methylation: 'No' },
  { name: 'KpnI', site: 'GGTACC', cutTop: 5, cutBottom: 1, overhang: "3'", type: 'Type II', methylation: 'No' },
  { name: 'XbaI', site: 'TCTAGA', cutTop: 1, cutBottom: 5, overhang: "5'", type: 'Type II', methylation: 'dam' },
  { name: 'NdeI', site: 'CATATG', cutTop: 2, cutBottom: 4, overhang: "5'", type: 'Type II', methylation: 'No' },
  { name: 'NcoI', site: 'CCATGG', cutTop: 1, cutBottom: 5, overhang: "5'", type: 'Type II', methylation: 'No' },
  { name: 'SmaI', site: 'CCCGGG', cutTop: 3, cutBottom: 3, overhang: "blunt", type: 'Type II', methylation: 'No' },
  { name: 'SpeI', site: 'ACTAGT', cutTop: 1, cutBottom: 5, overhang: "5'", type: 'Type II', methylation: 'No' },
  { name: 'SacI', site: 'GAGCTC', cutTop: 5, cutBottom: 1, overhang: "3'", type: 'Type II', methylation: 'No' },
  { name: 'SacII', site: 'CCGCGG', cutTop: 4, cutBottom: 2, overhang: "3'", type: 'Type II', methylation: 'No' },
  { name: 'BglII', site: 'AGATCT', cutTop: 1, cutBottom: 5, overhang: "5'", type: 'Type II', methylation: 'dam' },
  { name: 'ClaI', site: 'ATCGAT', cutTop: 2, cutBottom: 4, overhang: "5'", type: 'Type II', methylation: 'dam' },
  { name: 'DraI', site: 'TTTAAA', cutTop: 3, cutBottom: 3, overhang: "blunt", type: 'Type II', methylation: 'No' },
  { name: 'EcoRV', site: 'GATATC', cutTop: 3, cutBottom: 3, overhang: "blunt", type: 'Type II', methylation: 'No' },
  { name: 'SphI', site: 'GCATGC', cutTop: 5, cutBottom: 1, overhang: "3'", type: 'Type II', methylation: 'No' },
  { name: 'ApaI', site: 'GGGCCC', cutTop: 5, cutBottom: 1, overhang: "3'", type: 'Type II', methylation: 'dcm' },
  { name: 'AgeI', site: 'ACCGGT', cutTop: 1, cutBottom: 5, overhang: "5'", type: 'Type II', methylation: 'No' },
  { name: 'AvrII', site: 'CCTAGG', cutTop: 1, cutBottom: 5, overhang: "5'", type: 'Type II', methylation: 'No' },
  { name: 'BclI', site: 'TGATCA', cutTop: 1, cutBottom: 5, overhang: "5'", type: 'Type II', methylation: 'dam' },
  { name: 'BstXI', site: 'CCANNNNNNTGG', cutTop: 8, cutBottom: 4, overhang: "3'", type: 'Type II', methylation: 'No' },
  { name: 'MluI', site: 'ACGCGT', cutTop: 1, cutBottom: 5, overhang: "5'", type: 'Type II', methylation: 'No' },
  { name: 'NheI', site: 'GCTAGC', cutTop: 1, cutBottom: 5, overhang: "5'", type: 'Type II', methylation: 'No' },
  { name: 'PvuI', site: 'CGATCG', cutTop: 4, cutBottom: 2, overhang: "3'", type: 'Type II', methylation: 'No' },
  { name: 'PvuII', site: 'CAGCTG', cutTop: 3, cutBottom: 3, overhang: "blunt", type: 'Type II', methylation: 'No' },
  { name: 'ScaI', site: 'AGTACT', cutTop: 3, cutBottom: 3, overhang: "blunt", type: 'Type II', methylation: 'No' },
  { name: 'StuI', site: 'AGGCCT', cutTop: 3, cutBottom: 3, overhang: "blunt", type: 'Type II', methylation: 'dcm' },
  { name: 'PacI', site: 'TTAATTAA', cutTop: 5, cutBottom: 3, overhang: "3'", type: 'Type II (8-cutter)', methylation: 'No' },
  { name: 'AscI', site: 'GGCGCGCC', cutTop: 2, cutBottom: 6, overhang: "5'", type: 'Type II (8-cutter)', methylation: 'CpG' },
  { name: 'FseI', site: 'GGCCGGCC', cutTop: 6, cutBottom: 2, overhang: "3'", type: 'Type II (8-cutter)', methylation: 'CpG' },
  { name: 'PmeI', site: 'GTTTAAAC', cutTop: 4, cutBottom: 4, overhang: "blunt", type: 'Type II (8-cutter)', methylation: 'No' },
  { name: 'SbfI', site: 'CCTGCAGG', cutTop: 6, cutBottom: 2, overhang: "3'", type: 'Type II (8-cutter)', methylation: 'No' },
  { name: 'SfiI', site: 'GGCCNNNNNGGCC', cutTop: 8, cutBottom: 5, overhang: "3'", type: 'Type II', methylation: 'No' },
  
  // 4-cutters
  { name: 'AluI', site: 'AGCT', cutTop: 2, cutBottom: 2, overhang: "blunt", type: 'Type II (4-cutter)', methylation: 'No' },
  { name: 'DpnI', site: 'GATC', cutTop: 2, cutBottom: 2, overhang: "blunt", type: 'Type II (methyl-dependent)', methylation: 'dam' },
  { name: 'HaeIII', site: 'GGCC', cutTop: 2, cutBottom: 2, overhang: "blunt", type: 'Type II (4-cutter)', methylation: 'No' },
  { name: 'HpaII', site: 'CCGG', cutTop: 1, cutBottom: 3, overhang: "5'", type: 'Type II (4-cutter)', methylation: 'CpG' },
  { name: 'MspI', site: 'CCGG', cutTop: 1, cutBottom: 3, overhang: "5'", type: 'Type II (4-cutter)', methylation: 'No' },
  { name: 'RsaI', site: 'GTAC', cutTop: 2, cutBottom: 2, overhang: "blunt", type: 'Type II (4-cutter)', methylation: 'No' },
  { name: 'Sau3AI', site: 'GATC', cutTop: 0, cutBottom: 4, overhang: "5'", type: 'Type II (4-cutter)', methylation: 'No' },
  { name: 'TaqI', site: 'TCGA', cutTop: 1, cutBottom: 3, overhang: "5'", type: 'Type II (4-cutter)', methylation: 'dam' },
  
  // Type IIS (Golden Gate cloning)
  { name: 'BsaI', site: 'GGTCTC', cutTop: 7, cutBottom: 11, overhang: "5'", type: 'Type IIS', methylation: 'No' },
  { name: 'BsmBI', site: 'CGTCTC', cutTop: 7, cutBottom: 11, overhang: "5'", type: 'Type IIS', methylation: 'No' },
  { name: 'SapI', site: 'GCTCTTC', cutTop: 8, cutBottom: 11, overhang: "5'", type: 'Type IIS', methylation: 'No' },
  { name: 'BbsI', site: 'GAAGAC', cutTop: 8, cutBottom: 12, overhang: "5'", type: 'Type IIS', methylation: 'No' },
  { name: 'AarI', site: 'CACCTGC', cutTop: 11, cutBottom: 15, overhang: "5'", type: 'Type IIS', methylation: 'No' },
  { name: 'PaqCI', site: 'CACCTGC', cutTop: 11, cutBottom: 15, overhang: "5'", type: 'Type IIS', methylation: 'No' }
];

/**
 * Scan DNA sequence for restriction enzyme cut sites
 * @param {string} sequence - DNA sequence
 * @param {boolean} isCircular - circular or linear topology
 * @param {Array} customEnzymeList - optional enzyme sublist to test
 * @returns {Array} List of cut sites with coordinates and enzyme details
 */
export function findRestrictionSites(sequence, isCircular = true, customEnzymeList = RESTRICTION_ENZYMES) {
  const clean = cleanDnaSequence(sequence);
  const len = clean.length;
  if (len === 0) return [];

  // For circular sequences, allow recognition sites spanning the origin
  // Max site length in database is 13 (e.g. SfiI)
  const maxSiteLen = 15;
  const searchSeq = isCircular ? clean + clean.substring(0, maxSiteLen) : clean;
  const results = [];

  for (const enzyme of customEnzymeList) {
    const regex = iupacToRegex(enzyme.site);
    let match;

    while ((match = regex.exec(searchSeq)) !== null) {
      const matchIndex = match.index; // 0-based
      // If circular, ignore matches that start past the original sequence length
      if (matchIndex >= len) break;

      // Cut position on forward strand (1-based DNA coordinate)
      let cutPos = matchIndex + enzyme.cutTop;
      if (cutPos > len) {
        cutPos = cutPos - len;
      } else if (cutPos <= 0) {
        cutPos = cutPos + len;
      }

      // Recognition site start and end (1-based)
      const siteStart = matchIndex + 1;
      let siteEnd = matchIndex + match[0].length;
      if (isCircular && siteEnd > len) {
        siteEnd = siteEnd - len;
      }

      results.push({
        enzyme: enzyme.name,
        site: enzyme.site,
        matchedSeq: match[0],
        overhang: enzyme.overhang,
        type: enzyme.type,
        methylation: enzyme.methylation,
        cutTop: enzyme.cutTop,
        cutBottom: enzyme.cutBottom,
        cutPosition: cutPos,
        start: siteStart,
        end: siteEnd,
        strand: 1
      });

      // Avoid infinite loop on zero-length matches (shouldn't happen for enzyme sites)
      if (match.index === regex.lastIndex) {
        regex.lastIndex++;
      }
    }

    // For non-palindromic enzymes (like Type IIS BsaI, SapI), also search reverse complement
    const revSite = cleanDnaSequence(enzyme.site).split('').reverse().join('');
    const compSite = complement(revSite);
    if (compSite !== enzyme.site) {
      const revRegex = iupacToRegex(compSite);
      let revMatch;
      while ((revMatch = revRegex.exec(searchSeq)) !== null) {
        const matchIndex = revMatch.index;
        if (matchIndex >= len) break;

        // Cut position on forward strand when cut from reverse strand site
        let cutPos = matchIndex + (revMatch[0].length - enzyme.cutTop);
        if (cutPos > len) cutPos = cutPos - len;
        if (cutPos <= 0) cutPos = cutPos + len;

        const siteStart = matchIndex + 1;
        let siteEnd = matchIndex + revMatch[0].length;
        if (isCircular && siteEnd > len) siteEnd = siteEnd - len;

        results.push({
          enzyme: enzyme.name,
          site: enzyme.site,
          matchedSeq: revMatch[0],
          overhang: enzyme.overhang,
          type: enzyme.type,
          methylation: enzyme.methylation,
          cutTop: enzyme.cutTop,
          cutBottom: enzyme.cutBottom,
          cutPosition: cutPos,
          start: siteStart,
          end: siteEnd,
          strand: -1
        });

        if (revMatch.index === revRegex.lastIndex) {
          revRegex.lastIndex++;
        }
      }
    }
  }

  // Sort cut sites by coordinate
  results.sort((a, b) => a.cutPosition - b.cutPosition);
  return results;
}

/**
 * Group restriction sites by enzyme name to determine frequencies (unique, 2-cutters, multi)
 */
export function groupSitesByEnzyme(sites, allEnzymes = RESTRICTION_ENZYMES) {
  const map = new Map();
  for (const enzyme of allEnzymes) {
    map.set(enzyme.name, {
      enzyme,
      count: 0,
      sites: []
    });
  }

  for (const site of sites) {
    if (map.has(site.enzyme)) {
      const entry = map.get(site.enzyme);
      entry.count++;
      entry.sites.push(site);
    }
  }

  return Array.from(map.values());
}

/**
 * Simulate restriction enzyme digestion and calculate fragment sizes
 * @param {string} sequence - DNA sequence
 * @param {Array<string>} enzymeNames - Names of enzymes used in digest
 * @param {boolean} isCircular - circular or linear topology
 * @returns {Array<Object>} List of fragments with sizes and boundaries
 */
export function simulateDigest(sequence, enzymeNames, isCircular = true) {
  const clean = cleanDnaSequence(sequence);
  const len = clean.length;
  if (!len) return [];

  const selectedEnzymes = RESTRICTION_ENZYMES.filter(e => enzymeNames.includes(e.name));
  const sites = findRestrictionSites(clean, isCircular, selectedEnzymes);

  if (sites.length === 0) {
    // Uncut sequence
    return [{
      fragmentIndex: 1,
      size: len,
      start: 1,
      end: len,
      leftCutBy: 'None (Uncut)',
      rightCutBy: 'None (Uncut)',
      sequence: clean
    }];
  }

  // Sort distinct cut positions
  const sortedSites = [...sites].sort((a, b) => a.cutPosition - b.cutPosition);
  const fragments = [];

  if (isCircular) {
    if (sortedSites.length === 1) {
      // Linearized plasmid (1 cut)
      fragments.push({
        fragmentIndex: 1,
        size: len,
        start: sortedSites[0].cutPosition,
        end: sortedSites[0].cutPosition,
        leftCutBy: sortedSites[0].enzyme,
        rightCutBy: sortedSites[0].enzyme,
        sequence: clean.substring(sortedSites[0].cutPosition - 1) + clean.substring(0, sortedSites[0].cutPosition - 1)
      });
    } else {
      for (let i = 0; i < sortedSites.length; i++) {
        const current = sortedSites[i];
        const next = sortedSites[(i + 1) % sortedSites.length];
        let size = 0;
        let fragSeq = '';

        if (next.cutPosition > current.cutPosition) {
          size = next.cutPosition - current.cutPosition;
          fragSeq = clean.substring(current.cutPosition - 1, next.cutPosition - 1);
        } else {
          // Wrap around origin
          size = (len - current.cutPosition) + next.cutPosition;
          fragSeq = clean.substring(current.cutPosition - 1) + clean.substring(0, next.cutPosition - 1);
        }

        fragments.push({
          fragmentIndex: i + 1,
          size,
          start: current.cutPosition,
          end: next.cutPosition,
          leftCutBy: current.enzyme,
          rightCutBy: next.enzyme,
          sequence: fragSeq
        });
      }
    }
  } else {
    // Linear DNA digestion
    // Left end to first cut
    let prevPos = 1;
    let prevEnzyme = '5\' End';
    for (let i = 0; i < sortedSites.length; i++) {
      const site = sortedSites[i];
      const size = site.cutPosition - prevPos;
      if (size > 0) {
        fragments.push({
          fragmentIndex: fragments.length + 1,
          size,
          start: prevPos,
          end: site.cutPosition,
          leftCutBy: prevEnzyme,
          rightCutBy: site.enzyme,
          sequence: clean.substring(prevPos - 1, site.cutPosition - 1)
        });
      }
      prevPos = site.cutPosition;
      prevEnzyme = site.enzyme;
    }
    // Last cut to right end
    const lastSize = len - prevPos + 1;
    if (lastSize > 0) {
      fragments.push({
        fragmentIndex: fragments.length + 1,
        size: lastSize,
        start: prevPos,
        end: len,
        leftCutBy: prevEnzyme,
        rightCutBy: '3\' End',
        sequence: clean.substring(prevPos - 1)
      });
    }
  }

  // Sort fragments descending by size (as on agarose gel)
  return fragments.sort((a, b) => b.size - a.size);
}

/**
 * Compute detailed molecular cleavage geometry for a restriction site:
 * exact recognition-site base positions, forward/reverse strand cut coordinates,
 * sticky/blunt end classification, overhang sequence, and visual cleavage diagram data.
 *
 * @param {Object} site - A site object returned by findRestrictionSites()
 * @param {string} sequence - Full plasmid/DNA sequence
 * @param {boolean} isCircular - Circular or linear topology
 * @returns {Object|null} Detailed cleavage geometry
 */
export function getCutDetails(site, sequence, isCircular = true) {
  if (!site || !sequence) return null;
  const clean = cleanDnaSequence(sequence);
  const len = clean.length;
  if (len === 0) return null;

  const enzymeDef = RESTRICTION_ENZYMES.find(e => e.name === site.enzyme) || {};
  const cutTop = typeof site.cutTop === 'number' ? site.cutTop : enzymeDef.cutTop;
  const cutBottom = typeof site.cutBottom === 'number' ? site.cutBottom : enzymeDef.cutBottom;
  if (typeof cutTop !== 'number' || typeof cutBottom !== 'number') return null;

  const recognitionSite = site.site || enzymeDef.site || '';
  const siteLen = (site.matchedSeq && site.matchedSeq.length) || recognitionSite.length;
  const matchIndex = site.start - 1; // 0-based start of recognition site on top strand
  const strand = site.strand === -1 ? -1 : 1;

  // Offsets relative to matchIndex where cuts occur (cut happens AFTER offset bases from matchIndex)
  // On strand +1: top strand cuts at cutTop, bottom strand cuts at cutBottom.
  // On strand -1 (non-palindromic reverse strand): plasmid top strand is the enzyme's bottom strand
  // (cuts at siteLen - cutBottom) and plasmid bottom strand is the enzyme's top strand (cuts at siteLen - cutTop).
  const topOffset = strand === 1 ? cutTop : (siteLen - cutBottom);
  const bottomOffset = strand === 1 ? cutBottom : (siteLen - cutTop);

  const wrapPos = (pos1Based) => {
    if (isCircular) {
      return (((pos1Based - 1) % len) + len) % len + 1;
    }
    return pos1Based;
  };

  const baseAtOffset = (relOffset) => {
    const rawPos = matchIndex + relOffset + 1; // 1-based
    if (!isCircular && (rawPos < 1 || rawPos > len)) return null;
    const pos = wrapPos(rawPos);
    return { pos, top: clean[pos - 1], bottom: complement(clean[pos - 1]) };
  };

  // Exact 1-based positions of the bases making up the recognition site
  const sitePositions = [];
  let matchedTop = '';
  for (let i = 0; i < siteLen; i++) {
    const b = baseAtOffset(i);
    if (b) {
      sitePositions.push(b.pos);
      matchedTop += b.top;
    }
  }
  const matchedBottom = complement(matchedTop);

  // Overhang geometry
  const minCut = Math.min(topOffset, bottomOffset);
  const maxCut = Math.max(topOffset, bottomOffset);
  const overhangLength = maxCut - minCut;
  const isBlunt = overhangLength === 0;
  const isSticky = !isBlunt;

  let overhangType = 'blunt';
  let overhangLabel = 'Blunt End';
  if (topOffset < bottomOffset) {
    overhangType = "5'";
    overhangLabel = `5' Sticky End (${overhangLength} nt)`;
  } else if (topOffset > bottomOffset) {
    overhangType = "3'";
    overhangLabel = `3' Sticky End (${overhangLength} nt)`;
  }

  const overhangPositions = [];
  let overhangSeqTop = '';
  let overhangSeqBottom = '';
  for (let off = minCut; off < maxCut; off++) {
    const b = baseAtOffset(off);
    if (b) {
      overhangPositions.push(b.pos);
      overhangSeqTop += b.top;
      overhangSeqBottom += b.bottom;
    }
  }

  // Exact 1-based base coordinate immediately BEFORE each cut (cut happens after this base)
  // If rawCutAfter === 0 on linear DNA, cut occurs before base 1 (topCutAfter = 0, topCutBefore = 1).
  const resolveCutBoundary = (offset) => {
    const rawAfter = matchIndex + offset; // 1-based base to left of cut (0 means before base 1)
    const rawBefore = rawAfter + 1;       // 1-based base to right of cut
    if (isCircular) {
      return {
        after: wrapPos(rawAfter),
        before: wrapPos(rawBefore),
        outOfBounds: false
      };
    }
    const outOfBounds = rawAfter < 0 || rawAfter > len;
    return {
      after: rawAfter >= 1 && rawAfter <= len ? rawAfter : (rawAfter === 0 ? 0 : null),
      before: rawBefore >= 1 && rawBefore <= len ? rawBefore : null,
      outOfBounds
    };
  };

  const topCut = resolveCutBoundary(topOffset);
  const bottomCut = resolveCutBoundary(bottomOffset);

  // Build local display window covering both recognition site and cleavage site (important for Type IIS & 0-offset)
  const winMinOff = Math.min(0, topOffset, bottomOffset);
  const winMaxOff = Math.max(siteLen, topOffset, bottomOffset);
  const windowBases = [];
  let winTopStr = '';
  let winBottomStr = '';
  let winOffsetShift = 0;

  // Keep track of first valid offset in case linear sequence clips the left side
  let started = false;
  for (let off = winMinOff; off < winMaxOff; off++) {
    const b = baseAtOffset(off);
    if (b) {
      if (!started) {
        winOffsetShift = off;
        started = true;
      }
      const inSite = off >= 0 && off < siteLen;
      const inOverhang = off >= minCut && off < maxCut;
      windowBases.push({
        pos: b.pos,
        top: b.top,
        bottom: b.bottom,
        inSite,
        inOverhang
      });
      winTopStr += b.top;
      winBottomStr += b.bottom;
    }
  }

  const topCutIdx = Math.max(0, Math.min(windowBases.length, topOffset - winOffsetShift));
  const bottomCutIdx = Math.max(0, Math.min(windowBases.length, bottomOffset - winOffsetShift));

  const topStrandFormatted = `5'-${winTopStr.slice(0, topCutIdx)}▼${winTopStr.slice(topCutIdx)}-3'`;
  const bottomStrandFormatted = `3'-${winBottomStr.slice(0, bottomCutIdx)}▲${winBottomStr.slice(bottomCutIdx)}-5'`;

  return {
    enzyme: site.enzyme,
    recognitionSite,
    matchedSeq: matchedTop,
    matchedComp: matchedBottom,
    strand,
    type: site.type || enzymeDef.type || 'Type II',
    methylation: site.methylation || enzymeDef.methylation || 'No',
    siteStart: site.start,
    siteEnd: site.end,
    sitePositions,
    topCutAfter: topCut.after,
    topCutBefore: topCut.before,
    bottomCutAfter: bottomCut.after,
    bottomCutBefore: bottomCut.before,
    cutOutOfBounds: topCut.outOfBounds || bottomCut.outOfBounds,
    overhang: overhangType,
    overhangLabel,
    isSticky,
    isBlunt,
    overhangLength,
    overhangPositions,
    overhangSeqTop,
    overhangSeqBottom,
    topStrandFormatted,
    bottomStrandFormatted,
    window: {
      bases: windowBases,
      topStr: winTopStr,
      bottomStr: winBottomStr,
      topCutIdx,
      bottomCutIdx,
      leftEndTop: winTopStr.slice(0, topCutIdx),
      leftEndBottom: winBottomStr.slice(0, bottomCutIdx),
      rightEndTop: winTopStr.slice(topCutIdx),
      rightEndBottom: winBottomStr.slice(bottomCutIdx)
    }
  };
}
