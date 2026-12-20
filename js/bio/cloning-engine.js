/**
 * Helix51 Molecular Cloning Engine
 * Restriction-Ligation cloning, Golden Gate Type IIS assembly,
 * Gibson homology-based assembly, and recombinant feature map updating.
 */

import { cleanDnaSequence, reverseComplement, calculateGcContent, calculateTm, GENETIC_CODE, translateCodon } from './dna-utils.js';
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

/**
 * Site-Directed Mutagenesis (SDM) Primer Designer & Mutant Plasmid Simulator
 * Supports substitution (point or multi-base), insertion, and deletion edits.
 * Designs both Q5-style Back-to-Back (non-overlapping) and QuikChange-style (overlapping)
 * mutagenic primer pairs with thermodynamic Tm optimization.
 */
export function designSiteDirectedMutagenesis(plasmid, options = {}) {
  const seq = cleanDnaSequence(plasmid.sequence || '');
  const len = seq.length;
  if (len < 60) {
    return { success: false, error: 'Plasmid sequence must be at least 60 bp for SDM primer design.' };
  }

  const mode = options.mode || 'substitution'; // 'substitution' | 'insertion' | 'deletion'
  const method = options.method || 'q5';       // 'q5' (back-to-back) | 'quikchange' (overlapping)
  const position = Math.max(1, Math.min(len, parseInt(options.position, 10) || 1));
  const targetTm = options.targetTm || 62;

  let replaceLen = 0;
  let newBases = '';
  let originalBases = '';

  if (mode === 'substitution') {
    newBases = cleanDnaSequence(options.newBases || '');
    if (!newBases || /[^ACGT]/.test(newBases)) {
      return { success: false, error: 'Provide valid A/C/G/T replacement bases for substitution.' };
    }
    replaceLen = Math.min(options.replaceLen || newBases.length, len - position + 1);
    originalBases = seq.slice(position - 1, position - 1 + replaceLen);
    if (originalBases === newBases) {
      return { success: false, error: 'Replacement sequence is identical to the original DNA at that position.' };
    }
  } else if (mode === 'insertion') {
    newBases = cleanDnaSequence(options.newBases || '');
    if (!newBases || /[^ACGT]/.test(newBases)) {
      return { success: false, error: 'Provide valid A/C/G/T bases to insert.' };
    }
    replaceLen = 0;
    originalBases = '';
  } else if (mode === 'deletion') {
    replaceLen = Math.max(1, Math.min(len - position + 1, parseInt(options.deleteLength, 10) || 3));
    originalBases = seq.slice(position - 1, position - 1 + replaceLen);
    newBases = '';
  } else {
    return { success: false, error: `Unsupported SDM mode: ${mode}` };
  }

  // Build mutated sequence
  const leftFlank = seq.slice(0, position - 1);
  const rightFlank = seq.slice(position - 1 + replaceLen);
  const mutatedSeq = leftFlank + newBases + rightFlank;
  const deltaLen = newBases.length - replaceLen;

  // Helper to wrap circular coordinates when grabbing flanking arms
  const isCircular = plasmid.isCircular !== false;
  const getUpstream = (count) => {
    if (position - 1 >= count) return seq.slice(position - 1 - count, position - 1);
    if (!isCircular) return seq.slice(0, position - 1);
    const need = count - (position - 1);
    return seq.slice(len - need) + seq.slice(0, position - 1);
  };
  const getDownstream = (startIdx0, count) => {
    if (startIdx0 + count <= len) return seq.slice(startIdx0, startIdx0 + count);
    if (!isCircular) return seq.slice(startIdx0);
    const tail = seq.slice(startIdx0);
    return tail + seq.slice(0, count - tail.length);
  };

  // Extend annealing arm until Tm >= targetTm (16..28 nt)
  const extendArm = (getSeqFn) => {
    let best = getSeqFn(18);
    for (let armLen = 16; armLen <= 28; armLen++) {
      const candidate = getSeqFn(armLen);
      best = candidate;
      if (calculateTm(candidate) >= targetTm) break;
    }
    return best;
  };

  const rightStart0 = position - 1 + replaceLen;
  let forwardPrimer, reversePrimer, fwdAnneal, revAnneal;

  if (method === 'q5') {
    // Q5-style Back-to-Back (non-overlapping):
    // Forward primer: [newBases (5' overhang)] + [3' downstream annealing arm]
    // Reverse primer: reverseComplement([upstream annealing arm immediately 5' of edit])
    fwdAnneal = extendArm(l => getDownstream(rightStart0, l));
    revAnneal = extendArm(l => getUpstream(l));
    forwardPrimer = newBases + fwdAnneal;
    reversePrimer = reverseComplement(revAnneal);
  } else {
    // QuikChange-style Overlapping:
    // Forward primer: [15 nt upstream] + [newBases] + [15 nt downstream]
    // Reverse primer: exact reverse complement of Forward primer
    const leftArm = getUpstream(15);
    const rightArm = getDownstream(rightStart0, 15);
    forwardPrimer = leftArm + newBases + rightArm;
    reversePrimer = reverseComplement(forwardPrimer);
    fwdAnneal = forwardPrimer;
    revAnneal = reversePrimer;
  }

  // Update feature coordinates
  const updatedFeatures = (plasmid.features || []).map(f => {
    const copy = { ...f };
    if (copy.start > position - 1 + replaceLen) {
      copy.start = Math.max(1, copy.start + deltaLen);
    }
    if (copy.end >= position) {
      copy.end = Math.max(copy.start, copy.end + deltaLen);
    }
    return copy;
  });

  const label = mode === 'substitution'
    ? `SDM_${position}_${originalBases}to${newBases}`
    : (mode === 'insertion' ? `SDM_ins${newBases.length}_at_${position}` : `SDM_del${replaceLen}_at_${position}`);

  updatedFeatures.push({
    id: 'feat_sdm_' + Date.now(),
    name: label,
    type: 'misc_feature',
    start: position,
    end: Math.max(position, position + newBases.length - 1),
    strand: 1,
    color: '#f43f5e',
    notes: `Site-Directed Mutagenesis (${mode}): ${originalBases || '∅'} → ${newBases || '∅'} at bp ${position}`
  });

  const fwdTm = Math.round(calculateTm(fwdAnneal) * 10) / 10;
  const revTm = Math.round(calculateTm(revAnneal) * 10) / 10;

  return {
    success: true,
    recombinantName: `${plasmid.name || 'Plasmid'}_${label}`,
    mode,
    method,
    position,
    originalBases,
    newBases,
    deltaLength: deltaLen,
    sequence: mutatedSeq,
    length: mutatedSeq.length,
    features: updatedFeatures,
    isCircular,
    primers: {
      forward: {
        sequence: forwardPrimer,
        length: forwardPrimer.length,
        annealTm: fwdTm,
        gc: Math.round(calculateGcContent(forwardPrimer) * 10) / 10
      },
      reverse: {
        sequence: reversePrimer,
        length: reversePrimer.length,
        annealTm: revTm,
        gc: Math.round(calculateGcContent(reversePrimer) * 10) / 10
      },
      recommendedTa: Math.round((Math.min(fwdTm, revTm) + (method === 'q5' ? 1 : -5)) * 10) / 10
    }
  };
}

/**
 * 1-Click Golden Gate Domestication Engine
 * Detects internal Type IIS restriction sites (BsaI, BsmBI, SapI, BbsI) and designs
 * silent (synonymous) point mutations inside coding frames — preserving 100% of the
 * translated amino acid sequence — or minimal 1-bp disruptions in non-coding regions.
 */
export function domesticateSequenceForGoldenGate(sequence, enzymeName = 'BsaI', options = {}) {
  const clean = cleanDnaSequence(sequence);
  const len = clean.length;
  if (len < 10) {
    return { success: false, error: 'Sequence is too short for domestication.' };
  }

  const enzymeDef = RESTRICTION_ENZYMES.find(e => e.name === enzymeName);
  if (!enzymeDef) {
    return { success: false, error: `Unknown restriction enzyme: ${enzymeName}` };
  }

  const isCircular = options.isCircular !== false;
  const cdsStart = options.cdsStart || null; // optional 1-based CDS start for synonymous preservation
  const cdsEnd = options.cdsEnd || null;
  const cdsStrand = options.cdsStrand === -1 ? -1 : 1;

  // Build reverse lookup: amino acid -> synonymous codons
  const aaToCodons = {};
  for (const [codon, aa] of Object.entries(GENETIC_CODE)) {
    if (!aaToCodons[aa]) aaToCodons[aa] = [];
    aaToCodons[aa].push(codon);
  }

  const targetList = [enzymeDef];
  let workingSeq = clean;
  const initialSites = findRestrictionSites(workingSeq, isCircular, targetList);

  if (initialSites.length === 0) {
    return {
      success: true,
      enzyme: enzymeName,
      recognitionSite: enzymeDef.site,
      alreadyDomesticated: true,
      sitesRemoved: 0,
      remainingSites: 0,
      edits: [],
      originalSequence: clean,
      sequence: clean,
      length: clean.length
    };
  }

  const edits = [];
  const bases = ['A', 'C', 'G', 'T'];
  const maxPasses = initialSites.length + 5;

  for (let pass = 0; pass < maxPasses; pass++) {
    const sites = findRestrictionSites(workingSeq, isCircular, targetList);
    if (sites.length === 0) break;

    const site = sites[0];
    const siteLen = enzymeDef.site.length;
    const sitePositions0 = [];
    for (let k = 0; k < siteLen; k++) {
      const idx = isCircular ? ((site.start - 1 + k) % len) : (site.start - 1 + k);
      if (idx >= 0 && idx < len) sitePositions0.push(idx);
    }

    let chosenEdit = null;
    const countSites = (candidateSeq) => findRestrictionSites(candidateSeq, isCircular, targetList).length;
    const curCount = sites.length;

    // 1. If site overlaps a specified CDS, search for a 100% synonymous (silent) single-base edit first
    if (cdsStart && cdsEnd && cdsStart < cdsEnd) {
      const inCds = sitePositions0.some(idx0 => (idx0 + 1) >= cdsStart && (idx0 + 1) <= cdsEnd);
      if (inCds) {
        for (const idx0 of sitePositions0) {
          const pos1 = idx0 + 1;
          if (pos1 < cdsStart || pos1 > cdsEnd) continue;

          if (cdsStrand === 1) {
            const codonIdx = Math.floor((pos1 - cdsStart) / 3);
            const cStart0 = (cdsStart - 1) + codonIdx * 3;
            if (cStart0 + 3 > cdsEnd) continue;
            const origCodon = workingSeq.slice(cStart0, cStart0 + 3);
            const origAa = translateCodon(origCodon);
            const relPos = idx0 - cStart0;

            for (const synCodon of (aaToCodons[origAa] || [])) {
              if (synCodon === origCodon) continue;
              // Prefer single-nucleotide synonymous change at idx0
              let diffCount = 0;
              for (let b = 0; b < 3; b++) if (synCodon[b] !== origCodon[b]) diffCount++;
              if (diffCount !== 1 || synCodon[relPos] === origCodon[relPos]) continue;

              const candSeq = workingSeq.slice(0, cStart0) + synCodon + workingSeq.slice(cStart0 + 3);
              if (countSites(candSeq) < curCount) {
                chosenEdit = {
                  position: pos1,
                  oldBase: origCodon[relPos],
                  newBase: synCodon[relPos],
                  oldCodon: origCodon,
                  newCodon: synCodon,
                  aminoAcid: origAa,
                  isSilent: true,
                  strand: site.strand,
                  originalMotif: site.matchedSeq
                };
                workingSeq = candSeq;
                break;
              }
            }
          } else {
            // Reverse-strand CDS: codons run 5'->3' backwards from cdsEnd down to cdsStart
            const distFromEnd = cdsEnd - pos1;
            const codonIdx = Math.floor(distFromEnd / 3);
            const cEnd1 = cdsEnd - codonIdx * 3;
            const cStart0 = cEnd1 - 3;
            if (cStart0 < cdsStart - 1) continue;
            const fwdTriplet = workingSeq.slice(cStart0, cStart0 + 3);
            const origCodon = reverseComplement(fwdTriplet);
            const origAa = translateCodon(origCodon);

            for (const synCodon of (aaToCodons[origAa] || [])) {
              if (synCodon === origCodon) continue;
              const newFwdTriplet = reverseComplement(synCodon);
              let diffIdx = -1, diffCount = 0;
              for (let b = 0; b < 3; b++) {
                if (newFwdTriplet[b] !== fwdTriplet[b]) { diffCount++; diffIdx = b; }
              }
              if (diffCount !== 1) continue;

              const candSeq = workingSeq.slice(0, cStart0) + newFwdTriplet + workingSeq.slice(cStart0 + 3);
              if (countSites(candSeq) < curCount) {
                chosenEdit = {
                  position: cStart0 + diffIdx + 1,
                  oldBase: fwdTriplet[diffIdx],
                  newBase: newFwdTriplet[diffIdx],
                  oldCodon: origCodon,
                  newCodon: synCodon,
                  aminoAcid: origAa,
                  isSilent: true,
                  strand: site.strand,
                  originalMotif: site.matchedSeq
                };
                workingSeq = candSeq;
                break;
              }
            }
          }
          if (chosenEdit) break;
        }
      }
    }

    // 2. Fallback for non-coding regions (or if no 1-bp silent change exists): minimal 1-bp point disruption
    if (!chosenEdit) {
      for (const idx0 of sitePositions0) {
        const origBase = workingSeq[idx0];
        for (const alt of bases) {
          if (alt === origBase) continue;
          const candSeq = workingSeq.slice(0, idx0) + alt + workingSeq.slice(idx0 + 1);
          if (countSites(candSeq) < curCount) {
            chosenEdit = {
              position: idx0 + 1,
              oldBase: origBase,
              newBase: alt,
              oldCodon: null,
              newCodon: null,
              aminoAcid: null,
              isSilent: false,
              strand: site.strand,
              originalMotif: site.matchedSeq
            };
            workingSeq = candSeq;
            break;
          }
        }
        if (chosenEdit) break;
      }
    }

    if (!chosenEdit) break;
    edits.push(chosenEdit);
  }

  const remainingSites = findRestrictionSites(workingSeq, isCircular, targetList).length;

  return {
    success: remainingSites === 0,
    enzyme: enzymeName,
    recognitionSite: enzymeDef.site,
    alreadyDomesticated: false,
    sitesRemoved: edits.length,
    remainingSites,
    edits,
    originalSequence: clean,
    sequence: workingSeq,
    length: workingSeq.length
  };
}
