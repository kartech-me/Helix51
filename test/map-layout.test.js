import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PlasmidMap } from '../js/components/plasmid-map.js';

test('Plasmid Map Layout - Restriction Enzyme Tiered Staggering (Variable Line Lengths)', () => {
  const mockMcs = [
    { enzyme: 'EcoRI', cutPosition: 396 },
    { enzyme: 'SacI', cutPosition: 406 },
    { enzyme: 'KpnI', cutPosition: 412 },
    { enzyme: 'SmaI', cutPosition: 414 },
    { enzyme: 'BamHI', cutPosition: 417 },
    { enzyme: 'XbaI', cutPosition: 423 },
    { enzyme: 'SalI', cutPosition: 429 },
    { enzyme: 'PstI', cutPosition: 439 },
    { enzyme: 'SbfI', cutPosition: 439 }, // Identical cut position
    { enzyme: 'SphI', cutPosition: 445 },
    { enzyme: 'HindIII', cutPosition: 447 }
  ];

  const layout = PlasmidMap.prototype.layoutEnzymeSites(mockMcs, 2686);
  assert.equal(layout.length, mockMcs.length);

  // Verify that adjacent clustered sites receive different tiers (0, 1, 2, 3)
  const tiers = layout.map(l => l.tier);
  assert.ok(tiers.includes(0));
  assert.ok(tiers.includes(1));
  assert.ok(tiers.includes(2));
  assert.ok(tiers.includes(3));

  // Verify sites at the exact same position (PstI and SbfI at 439) have distinct tiers
  const pstI = layout.find(l => l.enzyme === 'PstI');
  const sbfI = layout.find(l => l.enzyme === 'SbfI');
  assert.notEqual(pstI.tier, sbfI.tier, 'Co-localized enzymes must receive different tiers to vary line lengths');

  // Verify line lengths calculated from tiers are strictly different
  const pstILen = 26 + pstI.tier * 22;
  const sbfILen = 26 + sbfI.tier * 22;
  assert.notEqual(pstILen, sbfILen, 'Radial leader line lengths must differ for co-localized sites');
});

test('Plasmid Map Layout - Angular Separation & Collision Prevention', () => {
  const mockMcs = [
    { enzyme: 'EcoRI', cutPosition: 396 },
    { enzyme: 'SacI', cutPosition: 406 },
    { enzyme: 'KpnI', cutPosition: 412 },
    { enzyme: 'SmaI', cutPosition: 414 },
    { enzyme: 'BamHI', cutPosition: 417 }
  ];

  const layout = PlasmidMap.prototype.layoutEnzymeSites(mockMcs, 2686);

  // Every adjacent pair of labels must have positive angular separation
  for (let i = 1; i < layout.length; i++) {
    const prev = layout[i - 1];
    const curr = layout[i];
    const sep = curr.labelAngle - prev.labelAngle;
    assert.ok(sep >= 0.045, `Separation between ${prev.enzyme} and ${curr.enzyme} must be >= 0.045 rad, got ${sep}`);
  }
});

test('Plasmid Map Layout - Isolated Sites Default to Tier 0', () => {
  const isolatedSites = [
    { enzyme: 'NdeI', cutPosition: 184 },
    { enzyme: 'SapI', cutPosition: 690 },
    { enzyme: 'BsaI', cutPosition: 1764 },
    { enzyme: 'ScaI', cutPosition: 2179 }
  ];

  const layout = PlasmidMap.prototype.layoutEnzymeSites(isolatedSites, 2686);
  assert.equal(layout.length, 4);

  // Isolated sites spaced far apart should all receive base tier 0 (cleanest representation)
  layout.forEach(site => {
    assert.equal(site.tier, 0, `Isolated site ${site.enzyme} should receive tier 0`);
  });
});

test('Plasmid Map Layout - Empty and Single Site Robustness', () => {
  assert.deepEqual(PlasmidMap.prototype.layoutEnzymeSites([], 1000), []);

  const single = [{ enzyme: 'EcoRI', cutPosition: 100 }];
  const singleLayout = PlasmidMap.prototype.layoutEnzymeSites(single, 1000);
  assert.equal(singleLayout.length, 1);
  assert.equal(singleLayout[0].tier, 0);
  assert.equal(singleLayout[0].cutAngle, singleLayout[0].labelAngle);
});

test('Sequence View Navigation - Map Selection to Block Row Mapping', () => {
  const lineLength = 60;
  const getLineStart = (pos) => Math.floor((pos - 1) / lineLength) * lineLength + 1;

  // Base 1 should map to block 1..60
  assert.equal(getLineStart(1), 1);
  assert.equal(getLineStart(60), 1);

  // Base 61 should map to block 61..120
  assert.equal(getLineStart(61), 61);

  // MCS cut sites in pUC19
  // EcoRI at 396 should map to block 361..420
  assert.equal(getLineStart(396), 361);

  // HindIII at 447 should map to block 421..480
  assert.equal(getLineStart(447), 421);

  // AmpR feature at 1400 should map to block 1381..1440
  assert.equal(getLineStart(1400), 1381);

  // Last base of pUC19 (2686) should map to block 2641..2686
  assert.equal(getLineStart(2686), 2641);
});

