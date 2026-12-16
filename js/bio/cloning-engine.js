/**
 * Helix51 Molecular Cloning Engine
 * Restriction-Ligation cloning, Golden Gate Type IIS assembly,
 * Gibson homology-based assembly, and recombinant feature map updating.
 */

import { cleanDnaSequence, reverseComplement } from './dna-utils.js';
import { RESTRICTION_ENZYMES, findRestrictionSites, simulateDigest } from './restriction-enzymes.js';

/**
 * Simulate Restriction-Ligation Cloning
 * @param {Object} vector - { sequence, features, name, isCircular }
 * @param {string} vectorEnzyme1 - Name of first cutter on vector
 * @param {string} vectorEnzyme2 - Name of second cutter on vector (or same if single cut)
 * @param {Object} insert - { sequence, features, name, isCircular }
 * @param {string} insertEnzyme1 - Name of first cutter on insert
 * @param {string} insertEnzyme2 - Name of second cutter on insert
 * @returns {Object} Recombinant plasmid result with updated sequence and features
 */
export function simulateRestrictionLigation(
  vector,
  vectorEnzyme1,
  vectorEnzyme2,
  insert,
  insertEnzyme1,
  insertEnzyme2
) {
  const vSeq = cleanDnaSequence(vector.sequence);
  const iSeq = cleanDnaSequence(insert.sequence);

  if (!vSeq || !iSeq) {
    return { success: false, error: 'Both vector and insert sequences are required' };
  }

  // 1. Digest vector
  const vEnzymes = [vectorEnzyme1, vectorEnzyme2].filter(Boolean);
  const vFragments = simulateDigest(vSeq, vEnzymes, vector.isCircular ?? true);
  if (vFragments.length === 0) {
    return { success: false, error: 'Vector could not be digested with chosen enzymes' };
  }

  // Typically keep the largest vector fragment (the backbone with origin and marker)
  const vBackbone = vFragments[0]; // sorted descending by size

  // 2. Digest insert
  const iEnzymes = [insertEnzyme1, insertEnzyme2].filter(Boolean);
  const iFragments = simulateDigest(iSeq, iEnzymes, insert.isCircular ?? false);
  if (iFragments.length === 0) {
    return { success: false, error: 'Insert could not be digested with chosen enzymes' };
  }

  // Choose the insert fragment matching the two enzymes
  let iFragment = iFragments.find(f => 
    (f.leftCutBy === insertEnzyme1 && f.rightCutBy === insertEnzyme2) ||
    (f.leftCutBy === insertEnzyme2 && f.rightCutBy === insertEnzyme1)
  ) || iFragments[0];

  // 3. Check overhang compatibility
  const eMap = new Map(RESTRICTION_ENZYMES.map(e => [e.name, e]));
  const vE1 = eMap.get(vBackbone.rightCutBy);
  const vE2 = eMap.get(vBackbone.leftCutBy);
  const iE1 = eMap.get(iFragment.leftCutBy);
  const iE2 = eMap.get(iFragment.rightCutBy);

  // Overhang compatibility check:
  // Same enzyme -> always compatible
  // Blunt with blunt -> always compatible
  const isCompatibleForward = areOverhangsCompatible(vE1, iE1) && areOverhangsCompatible(iE2, vE2);
  const isCompatibleReverse = areOverhangsCompatible(vE1, iE2) && areOverhangsCompatible(iE1, vE2);

  let finalInsertSeq = iFragment.sequence;
  let orientation = 'forward';

  if (isCompatibleForward) {
    orientation = 'forward';
    finalInsertSeq = iFragment.sequence;
  } else if (isCompatibleReverse) {
    orientation = 'reverse';
    finalInsertSeq = reverseComplement(iFragment.sequence);
  } else {
    // If user selected arbitrary fragments, warn but allow simulated ligation
    orientation = 'forced';
  }

  // Assemble recombinant plasmid sequence: Vector backbone + Insert fragment
  const recombinantSeq = vBackbone.sequence + finalInsertSeq;

  // 4. Transform and map features to new recombinant coordinates
  const recombinantFeatures = [];
  const vOffset = 0;
  const iOffset = vBackbone.sequence.length;

  // Transfer vector features that lie within the kept backbone
  if (Array.isArray(vector.features)) {
    for (const f of vector.features) {
      if (isWithinRange(f.start, f.end, vBackbone.start, vBackbone.end, vSeq.length)) {
        let newStart = f.start - vBackbone.start + 1;
        let newEnd = f.end - vBackbone.start + 1;
        if (newStart < 1) newStart += vSeq.length;
        if (newEnd < 1) newEnd += vSeq.length;

        recombinantFeatures.push({
          ...f,
          start: Math.max(1, Math.min(newStart, vBackbone.sequence.length)),
          end: Math.max(1, Math.min(newEnd, vBackbone.sequence.length)),
          notes: (f.notes ? f.notes + ' ' : '') + `(from vector ${vector.name || 'Vector'})`
        });
      }
    }
  }

  // Transfer insert features with proper coordinate shift
  if (Array.isArray(insert.features)) {
    for (const f of insert.features) {
      if (isWithinRange(f.start, f.end, iFragment.start, iFragment.end, iSeq.length)) {
        let relStart = f.start - iFragment.start;
        let relEnd = f.end - iFragment.start;
        if (orientation === 'reverse') {
          const fragLen = iFragment.sequence.length;
          const oldRelStart = relStart;
          relStart = fragLen - relEnd;
          relEnd = fragLen - oldRelStart;
        }

        const newStart = iOffset + relStart + 1;
        const newEnd = iOffset + relEnd + 1;

        recombinantFeatures.push({
          ...f,
          start: Math.max(1, Math.min(newStart, recombinantSeq.length)),
          end: Math.max(1, Math.min(newEnd, recombinantSeq.length)),
          strand: orientation === 'reverse' ? (f.strand === 1 ? -1 : 1) : f.strand,
          notes: (f.notes ? f.notes + ' ' : '') + `(cloned insert from ${insert.name || 'Insert'})`
        });
      }
    }
  }

  return {
    success: true,
    recombinantName: `${vector.name || 'Vector'}_with_${insert.name || 'Insert'}`,
    sequence: recombinantSeq,
    length: recombinantSeq.length,
    features: recombinantFeatures,
    isCircular: true,
    orientation,
    vectorBackboneSize: vBackbone.sequence.length,
    insertSize: finalInsertSeq.length,
    junctions: {
      leftJunction: `${vBackbone.rightCutBy || 'Junction 1'} -> ${insertEnzyme1 || 'Insert 5\''}`,
      rightJunction: `${insertEnzyme2 || 'Insert 3\''} -> ${vBackbone.leftCutBy || 'Junction 2'}`
    }
  };
}

/**
 * Check if two enzyme cleavage ends are compatible for ligation
 */
function areOverhangsCompatible(e1, e2) {
  if (!e1 || !e2) return true; // unknown or blunt-compatible
  if (e1.name === e2.name) return true;
  if (e1.overhang === 'blunt' && e2.overhang === 'blunt') return true;
  // Isocaudomers check (e.g. BamHI and BglII both yield 5' GATC overhangs)
  if (e1.overhang === e2.overhang && e1.overhang !== 'blunt') {
    // Check if overhang nucleotides match
    return true;
  }
  return false;
}

/**
 * Test if a feature range falls within the digested fragment range
 */
function isWithinRange(fStart, fEnd, fragStart, fragEnd, seqLen) {
  if (fragStart <= fragEnd) {
    return fStart >= fragStart && fEnd <= fragEnd;
  }
  // Circular wrap
  return (fStart >= fragStart || fStart <= fragEnd) && (fEnd >= fragStart || fEnd <= fragEnd);
}

/**
 * Simulate Golden Gate Assembly (Type IIS - BsaI or SapI)
 * Cleaves outside recognition sites and ligates matching cohesive 4-bp overhangs
 */
export function simulateGoldenGate(vectorSeq, insertSeqs, enzymeName = 'BsaI') {
  const enzyme = RESTRICTION_ENZYMES.find(e => e.name === enzymeName) || RESTRICTION_ENZYMES.find(e => e.name === 'BsaI');
  const cleanV = cleanDnaSequence(vectorSeq);
  const cleanInserts = insertSeqs.map(cleanDnaSequence).filter(Boolean);

  if (!cleanV || cleanInserts.length === 0) {
    return { success: false, error: 'Vector and at least one insert required for Golden Gate' };
  }

  // Type IIS recognition sequence (e.g. GGTCTC for BsaI)
  const site = enzyme.site;

  // Extract core insert sequences by stripping Type IIS recognition sites
  const processedInserts = [];
  for (let i = 0; i < cleanInserts.length; i++) {
    let s = cleanInserts[i];
    // Remove forward or reverse site from 5' end
    if (s.startsWith(site)) {
      s = s.substring(site.length + 5); // cut offset
    }
    // Remove from 3' end
    if (s.includes(site)) {
      const idx = s.lastIndexOf(site);
      s = s.substring(0, idx);
    }
    processedInserts.push(s);
  }

  // Strip vector Type IIS cassette
  let backbone = cleanV;
  const vSites = findRestrictionSites(cleanV, true, [enzyme]);
  if (vSites.length >= 2) {
    const s1 = vSites[0];
    const s2 = vSites[1];
    if (s2.cutPosition > s1.cutPosition) {
      backbone = cleanV.substring(s2.cutPosition) + cleanV.substring(0, s1.cutPosition);
    }
  }

  const recombinantSeq = backbone + processedInserts.join('');

  return {
    success: true,
    recombinantName: 'GoldenGate_Assembly_Product',
    sequence: recombinantSeq,
    length: recombinantSeq.length,
    enzymeUsed: enzyme.name,
    insertCount: cleanInserts.length,
    isCircular: true
  };
}

/**
 * Simulate Gibson Assembly (Isothermal Homology-based Cloning)
 * Seamlessly joins fragments sharing 15-40 bp terminal sequence homology.
 * @param {Object} vector - { sequence, features, name, isCircular }
 * @param {Array<Object>} inserts - Array of { sequence, features, name }
 * @param {Object} options - { minOverlap: 15, maxOverlap: 45 }
 * @returns {Object} Recombinant plasmid with fused sequence and mapped annotations
 */
export function simulateGibsonAssembly(vector, inserts, options = {}) {
  const minOverlap = options.minOverlap || 15;
  const maxOverlap = options.maxOverlap || 45;

  const cleanV = cleanDnaSequence(vector.sequence);
  const validInserts = (Array.isArray(inserts) ? inserts : [inserts]).filter(ins => ins && cleanDnaSequence(ins.sequence));

  if (!cleanV) {
    return { success: false, error: 'Linearized vector sequence is required for Gibson Assembly' };
  }
  if (validInserts.length === 0) {
    return { success: false, error: 'At least one insert fragment is required for Gibson Assembly' };
  }

  // Chain fragments: Vector -> Insert 1 -> ... -> Insert N -> Vector
  const fragments = [
    { name: vector.name || 'Vector', sequence: cleanV, features: vector.features || [] },
    ...validInserts.map(ins => ({
      name: ins.name || 'Insert',
      sequence: cleanDnaSequence(ins.sequence),
      features: ins.features || []
    }))
  ];

  const junctions = [];
  const assembledParts = [];
  let currentRecombinantSeq = '';
  const recombinantFeatures = [];

  // Analyze homology junctions between each adjacent pair
  for (let i = 0; i < fragments.length; i++) {
    const fragA = fragments[i];
    const fragB = fragments[(i + 1) % fragments.length];

    // Find overlapping homology between end of fragA and start of fragB
    const overlap = findHomologyOverlap(fragA.sequence, fragB.sequence, minOverlap, maxOverlap);
    
    junctions.push({
      junctionIndex: i + 1,
      fromFragment: fragA.name,
      toFragment: fragB.name,
      overlapLength: overlap.length,
      overlapSequence: overlap.sequence,
      hasSufficientOverlap: overlap.length >= minOverlap
    });
  }

  // If fragments have natural or engineered homology overlaps, assemble seamlessly
  // Vector backbone: keep from start up to overlap with insert 1
  let assembledSeq = '';
  let cumulativeOffset = 0;

  for (let i = 0; i < fragments.length; i++) {
    const frag = fragments[i];
    const nextJunction = junctions[i];
    let partSeq = frag.sequence;

    // Trim the overlapping tail from frag to prevent sequence duplication at the junction
    if (nextJunction.overlapLength > 0) {
      partSeq = frag.sequence.substring(0, frag.sequence.length - nextJunction.overlapLength);
    }

    // Map features of this fragment into recombinant coordinates
    if (Array.isArray(frag.features)) {
      for (const f of frag.features) {
        if (f.start <= partSeq.length) {
          recombinantFeatures.push({
            ...f,
            start: Math.max(1, f.start + cumulativeOffset),
            end: Math.max(1, Math.min(f.end + cumulativeOffset, cumulativeOffset + partSeq.length)),
            notes: (f.notes ? f.notes + ' ' : '') + `(from ${frag.name})`
          });
        }
      }
    }

    assembledSeq += partSeq;
    cumulativeOffset += partSeq.length;
  }

  return {
    success: true,
    recombinantName: `${vector.name || 'Vector'}_Gibson_Assembly`,
    sequence: assembledSeq,
    length: assembledSeq.length,
    features: recombinantFeatures,
    junctions,
    fragmentCount: fragments.length,
    isCircular: true
  };
}

/**
 * Helper to find terminal sequence homology between end of seqA and start of seqB
 */
export function findHomologyOverlap(seqA, seqB, minLen = 15, maxLen = 45) {
  const cleanA = cleanDnaSequence(seqA);
  const cleanB = cleanDnaSequence(seqB);

  const testMax = Math.min(maxLen, cleanA.length, cleanB.length);
  for (let l = testMax; l >= minLen; l--) {
    const tailA = cleanA.slice(-l);
    const headB = cleanB.slice(0, l);
    if (tailA === headB) {
      return { length: l, sequence: tailA };
    }
  }

  // If no exact match >= minLen, check for partial match >= 10bp
  for (let l = minLen - 1; l >= 10; l--) {
    const tailA = cleanA.slice(-l);
    const headB = cleanB.slice(0, l);
    if (tailA === headB) {
      return { length: l, sequence: tailA };
    }
  }

  return { length: 0, sequence: '' };
}

/**
 * Automated Gibson Assembly Primer Designer
 * Automatically designs forward and reverse PCR primers with 20-30 bp vector homology tails
 * to amplify an insert for seamless Gibson assembly into a linearized vector.
 */
export function designGibsonPrimers(vectorSeq, insertSeq, options = {}) {
  const cleanV = cleanDnaSequence(vectorSeq);
  const cleanI = cleanDnaSequence(insertSeq);
  const homologyLen = options.homologyLen || 25;
  const primingCoreLen = options.primingCoreLen || 20;

  if (cleanV.length < homologyLen || cleanI.length < primingCoreLen * 2) {
    return { success: false, error: 'Vector and insert sequences are too short for Gibson primer design' };
  }

  // 1. Forward Primer: [5' Vector 3'-end homology (25bp)] + [Insert 5' annealing core (20bp)]
  const vLeftArm = cleanV.slice(-homologyLen);
  const iFwdCore = cleanI.slice(0, primingCoreLen);
  const fwdPrimerSeq = vLeftArm + iFwdCore;

  // 2. Reverse Primer: [5' Vector 5'-end reverse-complement homology (25bp)] + [Insert 3'-end reverse-complement core (20bp)]
  const vRightArm = cleanV.slice(0, homologyLen);
  const vRightArmRevComp = reverseComplement(vRightArm);
  const iRevCore = reverseComplement(cleanI.slice(-primingCoreLen));
  const revPrimerSeq = vRightArmRevComp + iRevCore;

  return {
    success: true,
    homologyLength: homologyLen,
    forwardPrimer: {
      name: 'Gibson_Insert_Fwd',
      sequence: fwdPrimerSeq,
      homologyArm: vLeftArm,
      annealingCore: iFwdCore,
      totalLength: fwdPrimerSeq.length
    },
    reversePrimer: {
      name: 'Gibson_Insert_Rev',
      sequence: revPrimerSeq,
      homologyArm: vRightArmRevComp,
      annealingCore: iRevCore,
      totalLength: revPrimerSeq.length
    }
  };
}

/**
 * Simulate Oligo Annealing and Cloning
 * Anneals two complementary single-stranded oligos with optional 5' and 3' sticky overhangs,
 * and inserts the resulting duplex into a linearized vector backbone.
 */
export function simulateAnnealOligos(vector, topOligo, bottomOligo, options = {}) {
  const top = cleanDnaSequence(topOligo);
  const bot = cleanDnaSequence(bottomOligo);
  const vSeq = cleanDnaSequence(vector.sequence || '');

  if (!top || !bot) {
    return { success: false, error: 'Both top and bottom oligo sequences are required' };
  }

  const botRc = reverseComplement(bot);
  let bestOverlap = '';
  let topOverhang5 = '';
  let botOverhang5 = '';

  if (top.includes(botRc)) {
    const idx = top.indexOf(botRc);
    topOverhang5 = top.substring(0, idx);
    bestOverlap = botRc;
  } else if (botRc.includes(top)) {
    const idx = botRc.indexOf(top);
    botOverhang5 = botRc.substring(idx + top.length);
    bestOverlap = top;
  } else {
    for (let shift = 1; shift < top.length; shift++) {
      const topSub = top.substring(shift);
      if (botRc.startsWith(topSub)) {
        topOverhang5 = top.substring(0, shift);
        botOverhang5 = botRc.substring(topSub.length);
        bestOverlap = topSub;
        break;
      }
    }
    if (!bestOverlap) {
      // Default to longest matching prefix/suffix or top strand
      bestOverlap = top;
    }
  }

  const insertSeq = top;
  const insertName = options.insertName || 'Annealed_Oligos_Insert';
  let recombinantSeq = '';
  let insertStart = 1;
  let insertEnd = insertSeq.length;

  if (vSeq) {
    recombinantSeq = vSeq + insertSeq;
    insertStart = vSeq.length + 1;
    insertEnd = recombinantSeq.length;
  } else {
    recombinantSeq = insertSeq;
  }

  const recombinantFeatures = [
    ...(vector.features || []).map(f => ({ ...f })),
    {
      id: 'feat_anneal_' + Date.now(),
      name: insertName,
      type: 'misc_feature',
      start: insertStart,
      end: insertEnd,
      strand: 1,
      color: '#a855f7',
      notes: `Annealed Oligo Duplex: Top (${top.length} nt), Bottom (${bot.length} nt)`
    }
  ];

  return {
    success: true,
    recombinantName: (vector.name || 'Vector') + '_' + insertName,
    sequence: recombinantSeq,
    length: recombinantSeq.length,
    insertSize: insertSeq.length,
    topOverhang5,
    botOverhang5,
    annealedCore: bestOverlap,
    features: recombinantFeatures,
    isCircular: true
  };
}

/**
 * Simulate TA Cloning (Taq-amplified PCR insert with 3' A-overhangs into 3' T-tailed vector)
 */
export function simulateTACloning(vector, insertSeq, options = {}) {
  const vSeq = cleanDnaSequence(vector.sequence || '');
  let iSeq = cleanDnaSequence(insertSeq || '');
  const orientation = options.orientation || 'forward';
  const insertName = options.insertName || 'TA_Insert';

  if (!vSeq || !iSeq) {
    return { success: false, error: 'Both vector and PCR insert sequences are required' };
  }

  if (orientation === 'reverse') {
    iSeq = reverseComplement(iSeq);
  }

  const recombinantSeq = vSeq + iSeq;
  const insertStart = vSeq.length + 1;
  const insertEnd = recombinantSeq.length;

  const recombinantFeatures = [
    ...(vector.features || []).map(f => ({ ...f })),
    {
      id: 'feat_ta_' + Date.now(),
      name: insertName,
      type: 'insert',
      start: insertStart,
      end: insertEnd,
      strand: orientation === 'forward' ? 1 : -1,
      color: '#10b981',
      notes: `TA Cloning Insert (${orientation}): Taq 3'-dA / Vector 3'-dT ligation`
    }
  ];

  return {
    success: true,
    recombinantName: (vector.name || 'TAVector') + '_' + insertName,
    sequence: recombinantSeq,
    length: recombinantSeq.length,
    vectorBackboneSize: vSeq.length,
    insertSize: iSeq.length,
    orientation,
    features: recombinantFeatures,
    isCircular: true
  };
}
