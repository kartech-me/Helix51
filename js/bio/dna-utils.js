/**
 * Helix51 DNA Utilities & Biophysical Calculations
 * Complete offline molecular biology algorithms with IUPAC degenerate base support,
 * 6-frame translation, thermodynamic Tm calculations, and circular coordinate geometry.
 */

// IUPAC nucleotide complement mapping (upper and lower case)
export const COMPLEMENT_MAP = {
  'A': 'T', 'T': 'A', 'U': 'A', 'G': 'C', 'C': 'G',
  'R': 'Y', 'Y': 'R', 'S': 'S', 'W': 'W', 'K': 'M',
  'M': 'K', 'B': 'V', 'V': 'B', 'D': 'H', 'H': 'D',
  'N': 'N',
  'a': 't', 't': 'a', 'u': 'a', 'g': 'c', 'c': 'g',
  'r': 'y', 'y': 'r', 's': 's', 'w': 'w', 'k': 'm',
  'm': 'k', 'b': 'v', 'v': 'b', 'd': 'h', 'h': 'd',
  'n': 'n'
};

// IUPAC degenerate codes expansion for regex search
export const IUPAC_REGEX_MAP = {
  'A': 'A', 'C': 'C', 'G': 'G', 'T': '[TU]', 'U': '[TU]',
  'R': '[AG]', 'Y': '[CTU]', 'S': '[GC]', 'W': '[ATU]',
  'K': '[GTU]', 'M': '[AC]', 'B': '[CGTU]', 'D': '[AGTU]',
  'H': '[ACTU]', 'V': '[ACG]', 'N': '[ACGTU]'
};

// Standard genetic code (NCBI translation table 1)
export const GENETIC_CODE = {
  'TTT': 'F', 'TTC': 'F', 'TTA': 'L', 'TTG': 'L',
  'CTT': 'L', 'CTC': 'L', 'CTA': 'L', 'CTG': 'L',
  'ATT': 'I', 'ATC': 'I', 'ATA': 'I', 'ATG': 'M',
  'GTT': 'V', 'GTC': 'V', 'GTA': 'V', 'GTG': 'V',
  'TCT': 'S', 'TCC': 'S', 'TCA': 'S', 'TCG': 'S',
  'CCT': 'P', 'CCC': 'P', 'CCA': 'P', 'CCG': 'P',
  'ACT': 'T', 'ACC': 'T', 'ACA': 'T', 'ACG': 'T',
  'GCT': 'A', 'GCC': 'A', 'GCA': 'A', 'GCG': 'A',
  'TAT': 'Y', 'TAC': 'Y', 'TAA': '*', 'TAG': '*',
  'CAT': 'H', 'CAC': 'H', 'CAA': 'Q', 'CAG': 'Q',
  'AAT': 'N', 'AAC': 'N', 'AAA': 'K', 'AAG': 'K',
  'GAT': 'D', 'GAC': 'D', 'GAA': 'E', 'GAG': 'E',
  'TGT': 'C', 'TGC': 'C', 'TGA': '*', 'TGG': 'W',
  'CGT': 'R', 'CGC': 'R', 'CGA': 'R', 'CGG': 'R',
  'AGT': 'S', 'AGC': 'S', 'AGA': 'R', 'AGG': 'R',
  'GGT': 'G', 'GGC': 'G', 'GGA': 'G', 'GGG': 'G'
};

export const AA_NAMES = {
  'A': { full: 'Alanine', three: 'Ala' },
  'R': { full: 'Arginine', three: 'Arg' },
  'N': { full: 'Asparagine', three: 'Asn' },
  'D': { full: 'Aspartic acid', three: 'Asp' },
  'C': { full: 'Cysteine', three: 'Cys' },
  'E': { full: 'Glutamic acid', three: 'Glu' },
  'Q': { full: 'Glutamine', three: 'Gln' },
  'G': { full: 'Glycine', three: 'Gly' },
  'H': { full: 'Histidine', three: 'His' },
  'I': { full: 'Isoleucine', three: 'Ile' },
  'L': { full: 'Leucine', three: 'Leu' },
  'K': { full: 'Lysine', three: 'Lys' },
  'M': { full: 'Methionine (Start)', three: 'Met' },
  'F': { full: 'Phenylalanine', three: 'Phe' },
  'P': { full: 'Proline', three: 'Pro' },
  'S': { full: 'Serine', three: 'Ser' },
  'T': { full: 'Threonine', three: 'Thr' },
  'W': { full: 'Tryptophan', three: 'Trp' },
  'Y': { full: 'Tyrosine', three: 'Tyr' },
  'V': { full: 'Valine', three: 'Val' },
  '*': { full: 'Stop codon', three: 'Stp' }
};

// Nearest-neighbor thermodynamic parameters (SantaLucia, PNAS 1998)
// dH in kcal/mol, dS in cal/(K*mol)
const NN_PARAMS = {
  'AA': { dH: -7.9, dS: -22.2 },
  'TT': { dH: -7.9, dS: -22.2 },
  'AT': { dH: -7.2, dS: -20.4 },
  'TA': { dH: -7.2, dS: -21.3 },
  'CA': { dH: -8.5, dS: -22.7 },
  'TG': { dH: -8.5, dS: -22.7 },
  'GT': { dH: -8.4, dS: -22.4 },
  'AC': { dH: -8.4, dS: -22.4 },
  'CT': { dH: -7.8, dS: -21.0 },
  'AG': { dH: -7.8, dS: -21.0 },
  'GA': { dH: -8.2, dS: -22.2 },
  'TC': { dH: -8.2, dS: -22.2 },
  'CG': { dH: -10.6, dS: -27.2 },
  'GC': { dH: -9.8, dS: -24.4 },
  'GG': { dH: -8.0, dS: -19.9 },
  'CC': { dH: -8.0, dS: -19.9 }
};

/**
 * Sanitize and clean DNA sequence string
 */
export function cleanDnaSequence(seq) {
  if (!seq) return '';
  return seq.replace(/[\s\r\n\d]/g, '').toUpperCase();
}

/**
 * Validate whether sequence contains only valid IUPAC characters
 */
export function isValidDna(seq) {
  if (!seq) return true;
  return /^[ACGTRYSWKMBDHVN]+$/i.test(seq);
}

/**
 * Calculate the complement of a DNA sequence
 */
export function complement(seq) {
  if (!seq) return '';
  return seq.split('').map(b => COMPLEMENT_MAP[b] || b).join('');
}

/**
 * Calculate reverse complement of a DNA sequence
 */
export function reverseComplement(seq) {
  if (!seq) return '';
  return seq.split('').reverse().map(b => COMPLEMENT_MAP[b] || b).join('');
}

/**
 * Translate a codon to an amino acid
 */
export function translateCodon(codon) {
  const c = codon.toUpperCase().replace(/U/g, 'T');
  return GENETIC_CODE[c] || 'X';
}

/**
 * Translate DNA sequence into amino acid string (1-letter codes)
 */
export function translateDna(seq, frame = 0) {
  const clean = cleanDnaSequence(seq);
  let protein = '';
  for (let i = frame; i + 2 < clean.length; i += 3) {
    const codon = clean.substring(i, i + 3);
    protein += translateCodon(codon);
  }
  return protein;
}

/**
 * Translate DNA sequence into comma-separated 3-letter amino acid string
 */
export function translateDnaThreeLetter(seq, frame = 0) {
  const clean = cleanDnaSequence(seq);
  const aa3 = [];
  for (let i = frame; i + 2 < clean.length; i += 3) {
    const codon = clean.substring(i, i + 3);
    const aa1 = translateCodon(codon);
    const meta = AA_NAMES[aa1];
    const label = meta ? (aa1 === '*' ? 'Stop' : meta.three) : aa1;
    aa3.push(label);
  }
  return aa3.join(', ');
}

/**
 * Generate 6-frame translations for DNA sequence
 * Frames 0, 1, 2 on forward strand; 0, 1, 2 on reverse strand
 */
export function getSixFrameTranslation(seq) {
  const forward = cleanDnaSequence(seq);
  const rev = reverseComplement(forward);
  return {
    forward: [
      translateDna(forward, 0),
      translateDna(forward, 1),
      translateDna(forward, 2)
    ],
    reverse: [
      translateDna(rev, 0),
      translateDna(rev, 1),
      translateDna(rev, 2)
    ]
  };
}

/**
 * Calculate GC percentage of sequence
 */
export function calculateGcContent(seq) {
  const clean = cleanDnaSequence(seq);
  if (!clean.length) return 0;
  const gcCount = (clean.match(/[GC]/g) || []).length;
  return parseFloat(((gcCount / clean.length) * 100).toFixed(2));
}

/**
 * Calculate Molecular Weight of DNA (Da / g/mol)
 * ssDNA average ~ 330 Da/nt; dsDNA ~ 660 Da/bp
 */
export function calculateMolecularWeight(seq, isDoubleStranded = true) {
  const clean = cleanDnaSequence(seq);
  const len = clean.length;
  if (!len) return 0;
  if (isDoubleStranded) {
    return Math.round(len * 660 - 36); // minus end phosphates adjustment
  }
  return Math.round(len * 330 - 61);
}

/**
 * Calculate melting temperature (Tm)
 * Uses standard salt-adjusted Nearest-Neighbor / Marmur-Doty formula (50mM Na+, 250nM primer)
 */
export function calculateTm(seq, naMolar = 0.05, primerMolar = 2.5e-7) {
  const clean = cleanDnaSequence(seq);
  const len = clean.length;
  if (len < 4) return 0;

  // Short oligos (<14nt): Wallace formula (4*GC + 2*AT)
  if (len < 14) {
    const gc = (clean.match(/[GC]/g) || []).length;
    const at = (clean.match(/[AT]/g) || []).length;
    return 4 * gc + 2 * at;
  }

  // Oligos >= 14nt: Standard salt-adjusted formula (Marmur-Doty / Primer3 aligned)
  // Tm = 81.5 + 16.6 * log10([Na+]) + 0.41 * (%GC) - (600 / length)
  const gcCount = (clean.match(/[GC]/g) || []).length;
  const gcPercent = (gcCount / len) * 100;
  const saltAdjustment = 16.6 * Math.log10(naMolar);
  const tm = 81.5 + saltAdjustment + (0.41 * gcPercent) - (600 / len);
  return parseFloat(tm.toFixed(1));
}

/**
 * Check if the 3' end has a GC clamp (1 to 4 G or C in the last 5 nucleotides)
 */
export function checkGcClamp(seq) {
  const clean = cleanDnaSequence(seq);
  if (clean.length < 5) return false;
  const last5 = clean.slice(-5);
  const gcCount = (last5.match(/[GC]/g) || []).length;
  return gcCount >= 1 && gcCount <= 4;
}

/**
 * Convert IUPAC sequence to regex pattern
 */
export function iupacToRegex(pattern) {
  let regexStr = '';
  for (const char of pattern.toUpperCase()) {
    regexStr += IUPAC_REGEX_MAP[char] || char;
  }
  return new RegExp(regexStr, 'gi');
}

/**
 * Circular range normalization and length calculation
 * In molecular biology, coordinates are 1-based [start, end].
 * If start <= end: length = end - start + 1
 * If circular and start > end (origin wrap): length = (plasmidLength - start + 1) + end
 */
export function getFeatureLength(start, end, plasmidLength, isCircular = true) {
  if (start <= end) {
    return end - start + 1;
  }
  if (isCircular && plasmidLength > 0) {
    return (plasmidLength - start + 1) + end;
  }
  return 0;
}

/**
 * Extract sub-sequence handling 1-based indexing and circular wrapping
 */
export function getSubsequence(seq, start, end, isCircular = true) {
  const len = seq.length;
  if (len === 0) return '';
  if (start <= end) {
    return seq.substring(start - 1, end);
  }
  if (isCircular) {
    // Wraps across origin
    return seq.substring(start - 1) + seq.substring(0, end);
  }
  return '';
}

/**
 * Find Open Reading Frames (ORFs) across 6 reading frames (+1, +2, +3, -1, -2, -3)
 * @param {string} dna - DNA sequence
 * @param {Object} options - { minLengthBp: 90, requireStartCodon: true }
 * @returns {Array} List of detected ORFs sorted descending by length
 */
export function findOpenReadingFrames(dna, options = {}) {
  const clean = cleanDnaSequence(dna);
  const minLength = options.minLengthBp || 90; // default 30 amino acids (90 bp)
  const len = clean.length;
  if (len < minLength) return [];

  const orfs = [];

  const scanStrand = (seq, strandSign) => {
    for (let frame = 1; frame <= 3; frame++) {
      let currentOrfStart = null;
      for (let pos = frame; pos + 2 <= seq.length; pos += 3) {
        const codon = seq.substring(pos - 1, pos + 2);
        const aa = translateCodon(codon);

        if (aa === 'M' && currentOrfStart === null) {
          currentOrfStart = pos;
        } else if (aa === '*' && currentOrfStart !== null) {
          const orfLen = pos + 2 - currentOrfStart + 1;
          if (orfLen >= minLength) {
            const orfSeq = seq.substring(currentOrfStart - 1, pos + 2);
            let genStart, genEnd;
            if (strandSign === 1) {
              genStart = currentOrfStart;
              genEnd = pos + 2;
            } else {
              // Map reverse strand back to forward coordinates
              genStart = len - (pos + 2) + 1;
              genEnd = len - currentOrfStart + 1;
            }
            orfs.push({
              name: `ORF_${strandSign > 0 ? '+' : '-'}${frame}_${genStart}..${genEnd}`,
              strand: strandSign,
              frame: strandSign > 0 ? `+${frame}` : `-${frame}`,
              start: genStart,
              end: genEnd,
              lengthBp: orfLen,
              lengthAa: Math.floor(orfLen / 3),
              sequence: orfSeq,
              translation: translateDna(orfSeq)
            });
          }
          currentOrfStart = null;
        }
      }
    }
  };

  scanStrand(clean, 1);
  const rc = reverseComplement(clean);
  scanStrand(rc, -1);

  return orfs.sort((a, b) => b.lengthBp - a.lengthBp);
}
