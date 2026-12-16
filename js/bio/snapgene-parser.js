/**
 * Helix51 SnapGene (.dna) Binary Format Parser
 * Reads native SnapGene .dna plasmid files, extracting DNA sequence,
 * topology (circular/linear), features, primers, and metadata.
 */

import { cleanDnaSequence } from './dna-utils.js';

export function parseSnapGeneDna(bufferOrUint8Array) {
  const bytes = bufferOrUint8Array instanceof Uint8Array
    ? bufferOrUint8Array
    : new Uint8Array(bufferOrUint8Array);

  if (bytes.length < 20) {
    throw new Error('Invalid SnapGene file: too short');
  }

  // Tag 9 header check: "SnapGene"
  const headerTag = bytes[0];
  if (headerTag !== 9) {
    throw new Error('Invalid SnapGene format: header packet missing');
  }

  let offset = 0;
  let sequence = '';
  let isCircular = true;
  let featuresXml = '';
  let primersXml = '';
  let notesXml = '';

  const decoder = new TextDecoder('utf-8');

  while (offset + 5 <= bytes.length) {
    const tag = bytes[offset];
    const len = ((bytes[offset + 1] << 24) |
                 (bytes[offset + 2] << 16) |
                 (bytes[offset + 3] << 8) |
                 bytes[offset + 4]) >>> 0; // unsigned 32-bit int

    const dataStart = offset + 5;
    const dataEnd = dataStart + len;
    if (dataEnd > bytes.length) break;

    const slice = bytes.subarray(dataStart, dataEnd);

    if (tag === 0) {
      // DNA Sequence Packet
      if (slice.length > 0) {
        // First byte has flags: bit 0 (0x01) indicates circular plasmid
        const flags = slice[0];
        isCircular = (flags & 0x01) === 0x01;
        // Remaining bytes are ASCII nucleotides
        const seqBytes = slice.subarray(1);
        sequence = decoder.decode(seqBytes);
      }
    } else if (tag === 10) {
      // Features XML packet
      featuresXml = decoder.decode(slice);
    } else if (tag === 5) {
      // Primers XML packet
      const text = decoder.decode(slice);
      if (text.includes('<Primers')) {
        primersXml = text;
      }
    } else if (tag === 6) {
      // Notes XML packet
      const text = decoder.decode(slice);
      if (text.includes('<Notes>')) {
        notesXml = text;
      }
    }

    offset = dataEnd;
  }

  const cleanSeq = cleanDnaSequence(sequence);

  // Parse Features from XML string
  const features = parseSnapGeneFeaturesXml(featuresXml);
  const primers = parseSnapGenePrimersXml(primersXml);
  const notes = parseSnapGeneNotesXml(notesXml);

  return {
    name: notes.customName || notes.name || 'SnapGene_Plasmid',
    length: cleanSeq.length,
    isCircular,
    sequence: cleanSeq,
    features,
    primers,
    description: notes.description || '',
    notes: notes.comments || ''
  };
}

/**
 * Lightweight XML regex parser for SnapGene features
 */
function parseSnapGeneFeaturesXml(xml) {
  if (!xml) return [];
  const features = [];
  const featureRegex = /<Feature\s+([^>]+)>([\s\S]*?)<\/Feature>/g;
  let match;

  while ((match = featureRegex.exec(xml)) !== null) {
    const attrs = match[1];
    const body = match[2];

    const nameMatch = attrs.match(/name="([^"]*)"/);
    const typeMatch = attrs.match(/type="([^"]*)"/);
    const dirMatch = attrs.match(/directionality="([^"]*)"/);

    const name = nameMatch ? nameMatch[1] : 'Feature';
    const type = typeMatch ? typeMatch[1] : 'misc_feature';
    // directionality: 1 = forward, 2 = reverse, 0 = non-directional
    let strand = 1;
    if (dirMatch) {
      const d = parseInt(dirMatch[1], 10);
      if (d === 2) strand = -1;
      else if (d === 0) strand = 0;
    }

    // Segment range="start-end" color="#hex"
    const segMatch = body.match(/<Segment\s+range="(\d+)-(\d+)"(?:\s+color="([^"]*)")?/);
    let start = 1;
    let end = 1;
    let color = '#4a90e2';

    if (segMatch) {
      start = parseInt(segMatch[1], 10);
      end = parseInt(segMatch[2], 10);
      if (segMatch[3]) color = segMatch[3];
    }

    // Extract notes or qualifiers from <V text="..."/>
    const noteMatch = body.match(/<V\s+text="([^"]*)"/);
    let notes = '';
    if (noteMatch) {
      notes = noteMatch[1].replace(/&lt;[^>]*&gt;/g, '').replace(/&[a-z]+;/g, ' ').trim();
    }

    features.push({
      name,
      type,
      start,
      end,
      strand,
      color,
      notes
    });
  }

  return features;
}

/**
 * Parse Primers from SnapGene Primers XML
 */
function parseSnapGenePrimersXml(xml) {
  if (!xml) return [];
  const primers = [];
  const primerRegex = /<Primer\s+([^>]+)>([\s\S]*?)<\/Primer>/g;
  let match;

  while ((match = primerRegex.exec(xml)) !== null) {
    const attrs = match[1];
    const nameMatch = attrs.match(/name="([^"]*)"/);
    const seqMatch = attrs.match(/sequence="([^"]*)"/);

    if (nameMatch && seqMatch) {
      primers.push({
        name: nameMatch[1],
        sequence: cleanDnaSequence(seqMatch[1])
      });
    }
  }

  return primers;
}

/**
 * Parse Notes from SnapGene Notes XML
 */
function parseSnapGeneNotesXml(xml) {
  if (!xml) return {};
  const res = {};
  const customNameMatch = xml.match(/<CustomMapLabel>([^<]*)<\/CustomMapLabel>/);
  if (customNameMatch) res.customName = customNameMatch[1];

  const descMatch = xml.match(/<Description>([^<]*)<\/Description>/);
  if (descMatch) res.description = descMatch[1].replace(/&lt;[^>]*&gt;/g, '').trim();

  const commMatch = xml.match(/<Comments>([^<]*)<\/Comments>/);
  if (commMatch) res.comments = commMatch[1].replace(/&lt;[^>]*&gt;/g, '').trim();

  return res;
}
