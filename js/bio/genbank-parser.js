/**
 * Helix51 GenBank Parser & Serializer
 * Complete NCBI & SnapGene/ApE compatible GenBank flat file import and export.
 */

import { cleanDnaSequence } from './dna-utils.js';

// Default standard colors for feature types
export const FEATURE_TYPE_COLORS = {
  'CDS': '#4a90e2',
  'gene': '#50e3c2',
  'promoter': '#b8e986',
  'terminator': '#d0021b',
  'rep_origin': '#f5a623',
  'primer_bind': '#bd10e0',
  'misc_feature': '#9013fe',
  'polyA_signal': '#e67e22',
  'regulatory': '#1abc9c',
  'binding_site': '#e74c3c',
  'protein_bind': '#3498db',
  'enhancer': '#2ecc71',
  'operator': '#f39c12'
};

/**
 * Parse a GenBank formatted text string
 */
export function parseGenBank(gbkText) {
  if (!gbkText || typeof gbkText !== 'string') {
    throw new Error('GenBank content must be a non-empty string');
  }

  const lines = gbkText.split(/\r?\n/);
  let name = 'Untitled_Plasmid';
  let length = 0;
  let isCircular = true;
  let definition = '';
  let accession = '';
  let organism = '';
  let sequence = '';
  const features = [];

  let inFeatures = false;
  let inOrigin = false;
  let currentFeature = null;
  let currentQualifierKey = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // LOCUS line
    if (line.startsWith('LOCUS')) {
      const parts = line.trim().split(/\s+/);
      if (parts.length > 1) name = parts[1];
      for (const p of parts) {
        if (/^\d+$/.test(p)) length = parseInt(p, 10);
        if (p.toLowerCase() === 'circular') isCircular = true;
        if (p.toLowerCase() === 'linear') isCircular = false;
      }
      continue;
    }

    if (line.startsWith('DEFINITION')) {
      definition = line.substring(12).trim();
      continue;
    }
    if (line.startsWith('ACCESSION')) {
      accession = line.substring(12).trim();
      continue;
    }
    if (line.startsWith('SOURCE') || line.startsWith('ORGANISM')) {
      organism = line.substring(12).trim();
      continue;
    }

    // FEATURES start
    if (line.startsWith('FEATURES')) {
      inFeatures = true;
      inOrigin = false;
      continue;
    }

    // ORIGIN start
    if (line.startsWith('ORIGIN')) {
      inFeatures = false;
      inOrigin = true;
      if (currentFeature && currentFeature.type !== 'source') {
        features.push(currentFeature);
        currentFeature = null;
      }
      continue;
    }

    // End of record
    if (line.startsWith('//')) {
      if (currentFeature && currentFeature.type !== 'source') {
        features.push(currentFeature);
        currentFeature = null;
      }
      break;
    }

    // Parse FEATURES block
    if (inFeatures) {
      // Feature type line starts with 5 spaces: "     CDS             100..500"
      if (/^\s{5}[A-Za-z0-9_]+/.test(line)) {
        if (currentFeature) {
          if (currentFeature.type !== 'source') {
            features.push(currentFeature);
          }
        }
        const trimmed = line.trim();
        const firstSpace = trimmed.indexOf(' ');
        const type = trimmed.substring(0, firstSpace);
        const locStr = trimmed.substring(firstSpace).trim();

        const loc = parseGenBankLocation(locStr);
        currentFeature = {
          type,
          name: '',
          start: loc.start,
          end: loc.end,
          strand: loc.strand,
          color: FEATURE_TYPE_COLORS[type] || '#7ed321',
          qualifiers: {},
          notes: ''
        };
        currentQualifierKey = null;
      } else if (line.startsWith('                     /') && currentFeature) {
        // Qualifier line: "                     /label=AmpR"
        const qual = line.substring(22);
        const eqIdx = qual.indexOf('=');
        if (eqIdx !== -1) {
          const key = qual.substring(0, eqIdx);
          let val = qual.substring(eqIdx + 1).replace(/^"|"$/g, '');
          currentQualifierKey = key;
          currentFeature.qualifiers[key] = val;

          if (key === 'label' || key === 'gene' || key === 'product') {
            if (!currentFeature.name) currentFeature.name = val;
          }
          if (key === 'note') {
            currentFeature.notes = val;
          }
          if (key === 'ApEinfo_fwdcolor' || key === 'ApEinfo_revcolor') {
            currentFeature.color = val;
          }
        } else {
          // Flag qualifier (e.g. /pseudo)
          const key = qual.trim();
          currentFeature.qualifiers[key] = true;
        }
      } else if (/^\s{21}/.test(line) && currentFeature && currentQualifierKey) {
        // Continuation of multiline qualifier
        const cont = line.trim().replace(/"$/g, '');
        currentFeature.qualifiers[currentQualifierKey] += ' ' + cont;
        if (currentQualifierKey === 'note') {
          currentFeature.notes += ' ' + cont;
        }
      }
      continue;
    }

    // Parse ORIGIN block sequence lines: "        1 gatc..."
    if (inOrigin) {
      const bases = line.replace(/[\d\s]/g, '');
      sequence += bases;
    }
  }

  // Final cleanup: set fallback feature names if absent
  for (let i = 0; i < features.length; i++) {
    if (!features[i].name) {
      features[i].name = features[i].qualifiers.label ||
                         features[i].qualifiers.gene ||
                         features[i].qualifiers.product ||
                         features[i].qualifiers.standard_name ||
                         `${features[i].type}_${i + 1}`;
    }
  }

  const cleanSeq = cleanDnaSequence(sequence);
  return {
    name: name || 'Plasmid',
    length: cleanSeq.length || length,
    isCircular,
    definition,
    accession,
    organism,
    sequence: cleanSeq,
    features
  };
}

/**
 * Parse GenBank location string like "100..500", "complement(200..800)", "join(1..50, 100..200)"
 */
function parseGenBankLocation(locStr) {
  let strand = 1;
  let cleanLoc = locStr.trim();

  if (cleanLoc.startsWith('complement(') && cleanLoc.endsWith(')')) {
    strand = -1;
    cleanLoc = cleanLoc.substring(11, cleanLoc.length - 1);
  }

  if (cleanLoc.startsWith('join(') && cleanLoc.endsWith(')')) {
    cleanLoc = cleanLoc.substring(5, cleanLoc.length - 1);
    const parts = cleanLoc.split(',');
    cleanLoc = parts[0]; // Primary span
  }

  const match = cleanLoc.match(/<?(\d+)\.\.>?(\d+)/);
  if (match) {
    return {
      start: parseInt(match[1], 10),
      end: parseInt(match[2], 10),
      strand
    };
  }

  const single = cleanLoc.match(/(\d+)/);
  if (single) {
    const pos = parseInt(single[1], 10);
    return { start: pos, end: pos, strand };
  }

  return { start: 1, end: 1, strand: 1 };
}

/**
 * Export plasmid object to standard GenBank flat file text
 */
export function exportGenBank(plasmid) {
  const name = (plasmid.name || 'PLASMID').replace(/\s+/g, '_').substring(0, 16);
  const seq = cleanDnaSequence(plasmid.sequence || '');
  const len = seq.length;
  const topology = (plasmid.isCircular ?? true) ? 'circular' : 'linear';
  const now = new Date();
  const dateStr = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-').toUpperCase();

  let out = '';
  // LOCUS line: columns 1-12 LOCUS, 13-28 name, 29-40 length, 41-47 bp, 48-53 molecule, 56-63 topology, 65-67 division, 69-79 date
  out += `LOCUS       ${name.padEnd(16)} ${String(len).padStart(11)} bp    DNA     ${topology.padEnd(8)} SYN ${dateStr}\n`;
  out += `DEFINITION  ${plasmid.definition || plasmid.name || 'Recombinant plasmid generated by Helix51.'}\n`;
  out += `ACCESSION   ${plasmid.accession || '.'}\n`;
  out += `VERSION     ${plasmid.accession ? plasmid.accession + '.1' : '.'}\n`;
  out += `SOURCE      ${plasmid.organism || 'Synthetic construct'}\n`;
  out += `  ORGANISM  ${plasmid.organism || 'Synthetic construct'}\n`;
  out += `            .\n`;
  out += `FEATURES             Location/Qualifiers\n`;

  // Source feature covering full length
  out += `     source          1..${len}\n`;
  out += `                     /organism="${plasmid.organism || 'Synthetic construct'}"\n`;
  out += `                     /mol_type="other DNA"\n`;

  // Annotated features
  if (Array.isArray(plasmid.features)) {
    for (const f of plasmid.features) {
      const type = (f.type || 'misc_feature').padEnd(16);
      let loc = `${f.start}..${f.end}`;
      if (f.strand === -1) {
        loc = `complement(${loc})`;
      }
      out += `     ${type}${loc}\n`;
      if (f.name) {
        out += `                     /label="${f.name}"\n`;
      }
      if (f.color) {
        out += `                     /ApEinfo_fwdcolor="${f.color}"\n`;
        out += `                     /ApEinfo_revcolor="${f.color}"\n`;
      }
      if (f.notes) {
        out += `                     /note="${f.notes}"\n`;
      }
      if (f.qualifiers) {
        for (const [k, v] of Object.entries(f.qualifiers)) {
          if (['label', 'note', 'ApEinfo_fwdcolor', 'ApEinfo_revcolor'].includes(k)) continue;
          if (typeof v === 'boolean') {
            out += `                     /${k}\n`;
          } else {
            out += `                     /${k}="${v}"\n`;
          }
        }
      }
    }
  }

  // ORIGIN block
  out += `ORIGIN\n`;
  for (let i = 0; i < len; i += 60) {
    const chunk = seq.substring(i, i + 60);
    const lineNum = String(i + 1).padStart(9);
    // group by 10 bases
    const groups = [];
    for (let j = 0; j < chunk.length; j += 10) {
      groups.push(chunk.substring(j, j + 10).toLowerCase());
    }
    out += `${lineNum} ${groups.join(' ')}\n`;
  }
  out += `//\n`;

  return out;
}
