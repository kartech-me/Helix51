/**
 * Helix51 Peptide Tags and Protease Cleavage Sites Library
 * Authentic epitope tags and protease cleavage sites based on standard molecular biology protocols.
 */

import { cleanDnaSequence, reverseComplement } from './dna-utils.js';

export const EPITOPE_TAGS = [
  { name: '6xHis', sequence: 'CATCATCACCATCACCAC', translation: 'HHHHHH', category: 'Affinity Tag', description: 'Hexahistidine tag for immobilized metal affinity chromatography (IMAC/Ni-NTA)' },
  { name: '8xHis', sequence: 'CATCATCATCACCATCACCACCAC', translation: 'HHHHHHHH', category: 'Affinity Tag', description: 'Octahistidine tag for stringent Ni-NTA purification' },
  { name: '10xHis', sequence: 'CATCATCATCATCACCATCACCACCACCAC', translation: 'HHHHHHHHHH', category: 'Affinity Tag', description: 'Decahistidine tag for high-affinity metal resin binding' },
  { name: 'FLAG', sequence: 'GATTACAAGGATGACGACGATAAG', translation: 'DYKDDDDK', category: 'Epitope Tag', description: 'Octapeptide epitope tag recognized by anti-FLAG M1/M2 antibodies' },
  { name: 'Hemagglutinin (HA)', sequence: 'TACCCATACGATGTTCCAGATTACGCT', translation: 'YPYDVPDYA', category: 'Epitope Tag', description: 'Influenza virus hemagglutinin epitope for Western blot and co-IP' },
  { name: 'c-Myc', sequence: 'GAGCAGAAACTCATCTCTGAAGAGGATCTG', translation: 'EQKLISEEDL', category: 'Epitope Tag', description: 'Cellular human c-myc oncoprotein epitope recognized by 9E10 antibody' },
  { name: 'V5', sequence: 'GGTAAGCCTATCCCTAACCCTCTCCTCGGTCTCGATTCTACG', translation: 'GKPIPNPLLGLDST', category: 'Epitope Tag', description: 'Paramyxovirus SV5 epitope tag' },
  { name: 'Strep-Tag II', sequence: 'TGGAGCCACCCGCAGTTCGAAAAG', translation: 'WSHPQFEK', category: 'Affinity Tag', description: 'Octapeptide tag binding with high selectivity to Strep-Tactin' },
  { name: 'T7', sequence: 'ATGGCTAGCATGACTGGTGGACAGCAAATGGGT', translation: 'MASMTGGQQMG', category: 'Epitope Tag', description: 'Leader peptide of T7 major capsid protein' },
  { name: 'VSV-G', sequence: 'TATACAGACATAGAGATGAACCGACTTGGAAAG', translation: 'YTDIEMNRLGK', category: 'Epitope Tag', description: 'Vesicular stomatitis virus G protein tag' },
  { name: 'S-Tag', sequence: 'AAAGAAACCGCTGCTGCTAAATTCGAACGCCAGCACATGGACAGC', translation: 'KETAAAKFERQHMDS', category: 'Epitope Tag', description: 'Bovine pancreatic ribonuclease A peptide fragment' },
  { name: 'AviTag', sequence: 'GGCCTGAACGACATCTTCGAGGCTCAGAAAATCGAATGGCACGAA', translation: 'GLNDIFEAQKIEWHE', category: 'Biotinylation', description: '15-aa substrate peptide for BirA biotin ligase' },
  { name: 'Glu-Glu', sequence: 'GAGTACATGCCAATGGAG', translation: 'EYMPME', category: 'Epitope Tag', description: 'Polyoma virus medium T antigen tag' },
  { name: 'HSV', sequence: 'CAGCCAGAACTCGCCCCGGAAGACCCCGAGGAT', translation: 'QPELAPEDPED', category: 'Epitope Tag', description: 'Herpes simplex virus glycoprotein D tag' }
];

export const PROTEASE_SITES = [
  { name: 'TEV Protease', sequence: 'GAGGATCTGTACTTTCAGAGC', translation: 'EDLYFQS', cleavagePoint: 'Q-S', description: 'Tobacco Etch Virus protease recognition (cleaves ENLYFQ↓S/G)' },
  { name: 'Thrombin', sequence: 'CTGGTGCCGCGCGGCAGC', translation: 'LVPRGS', cleavagePoint: 'R-G', description: 'Cleaves between Arg and Gly in LVPR↓GS' },
  { name: 'Enterokinase', sequence: 'GACGACGACGACAAG', translation: 'DDDDK', cleavagePoint: 'K-', description: 'Cleaves C-terminal to (Asp)4-Lys: DDDDK↓' },
  { name: 'Factor Xa', sequence: 'ATCGAAGGTCGT', translation: 'IEGR', cleavagePoint: 'R-', description: 'Cleaves C-terminal to Arg in IEGR↓' },
  { name: 'PreScission Protease (HRV 3C)', sequence: 'CTGGAAGTTCTGTTCCAGGGGCCC', translation: 'LEVLFQGP', cleavagePoint: 'Q-G', description: 'Human Rhinovirus 3C protease (cleaves LEVLFQ↓GP)' },
  { name: 'Genenase I', sequence: 'CCAGGGGCCGCACACTAT', translation: 'PGAAHY', cleavagePoint: 'Y-', description: 'Engineered subtilisin variant cleavage site' }
];

/**
 * Scan DNA sequence for known epitope tags and protease cleavage sites
 * @param {string} dna - Sequence to search
 * @returns {Array} List of matches with positions, strand, and metadata
 */
export function findPeptideTagsInSequence(dna) {
  const clean = cleanDnaSequence(dna);
  const rc = reverseComplement(clean);
  const results = [];

  const allItems = [
    ...EPITOPE_TAGS.map(t => ({ ...t, kind: 'Epitope / Affinity Tag' })),
    ...PROTEASE_SITES.map(p => ({ ...p, kind: 'Protease Cleavage Site' }))
  ];

  for (const item of allItems) {
    const targetSeq = item.sequence;
    let idx = clean.indexOf(targetSeq);
    while (idx !== -1) {
      results.push({
        name: item.name,
        kind: item.kind,
        category: item.category || 'Protease',
        start: idx + 1,
        end: idx + targetSeq.length,
        strand: 1,
        sequence: targetSeq,
        translation: item.translation,
        description: item.description
      });
      idx = clean.indexOf(targetSeq, idx + 1);
    }

    // Check reverse strand
    const targetRc = reverseComplement(targetSeq);
    let rcIdx = clean.indexOf(targetRc);
    while (rcIdx !== -1) {
      results.push({
        name: item.name,
        kind: item.kind,
        category: item.category || 'Protease',
        start: rcIdx + 1,
        end: rcIdx + targetRc.length,
        strand: -1,
        sequence: targetRc,
        translation: item.translation,
        description: item.description
      });
      rcIdx = clean.indexOf(targetRc, rcIdx + 1);
    }
  }

  return results.sort((a, b) => a.start - b.start);
}
