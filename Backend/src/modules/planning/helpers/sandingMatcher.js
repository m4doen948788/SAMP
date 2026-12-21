const ExcelJS = require('exceljs');

function normRegion(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function normalizePhrase(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeEntityText(str) {
  let s = String(str || '').toLowerCase();
  s = s.replace(/\bsd\s*negeri\b/g, 'sdn');
  s = s.replace(/\bsd\s*n\b/g, 'sdn');
  s = s.replace(/\bsmp\s*negeri\b/g, 'smpn');
  s = s.replace(/\bsmp\s*n\b/g, 'smpn');
  s = s.replace(/\bsatu\s*atap\b/g, 'satap');
  s = s.replace(/[^a-z0-9\s]/g, ' ');
  const tokens = s
    .split(/\s+/)
    .filter(Boolean)
    .map(t => (/^\d+$/.test(t) ? String(parseInt(t, 10)) : t));
  return tokens.join(' ');
}

function buildEntityVariants(rawEntity) {
  const norm = normalizeEntityText(rawEntity);
  const tokens = norm.split(' ').filter(Boolean);
  if (tokens.length === 0) return [];

  const variants = new Set([norm]);
  if (tokens.length >= 3) {
    variants.add(tokens[0] + ' ' + tokens.slice(1).join(''));
  }
  const last = tokens[tokens.length - 1];
  if (/^\d+$/.test(last) && tokens.length >= 3) {
    variants.add([tokens[0], last, ...tokens.slice(1, -1)].join(' '));
  }

  return [...variants].map(v => ({
    phrase: v,
    regex: new RegExp(`(?:^|\\s)${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|\\s)`),
    compact: v.replace(/\s+/g, ''),
  }));
}

function matchEntityContiguous(variants, normText, compactText) {
  for (const v of variants) {
    if (v.regex.test(normText)) return true;
    if (v.compact.length >= 8 && compactText.includes(v.compact)) {
      const idx = compactText.indexOf(v.compact);
      const nextChar = compactText[idx + v.compact.length] || '';
      if (!/\d/.test(nextChar)) return true;
    }
  }
  return false;
}

/**
 * Build a lookup structure from DB phrase groups:
 * phraseGroups: Array<{ id, urusan, instansi, label, phrases: string[] }>
 */
function buildPhraseLookup(phraseGroups) {
  const exactMap = new Map(); // normalizedPhrase -> groupKey
  const sortedEntries = [];   // sorted longest-first for substring fallback

  for (const g of phraseGroups) {
    const groupKey = `GRP_${g.id || g.label}`;
    let phrases = g.phrases;
    if (typeof phrases === 'string') {
      try {
        phrases = JSON.parse(phrases);
      } catch {
        phrases = [];
      }
    }
    if (!Array.isArray(phrases)) continue;

    // Also include the group label itself as a valid phrase
    const allPhrases = [g.label, ...phrases];
    for (const p of allPhrases) {
      const norm = normalizePhrase(p);
      if (!norm) continue;
      if (!exactMap.has(norm)) {
        exactMap.set(norm, { groupKey, label: g.label });
      }
      sortedEntries.push({ norm, groupKey, label: g.label });
    }
  }

  // Deduplicate and sort longest-first
  const seen = new Set();
  const uniqueEntries = [];
  for (const e of sortedEntries) {
    if (!seen.has(e.norm)) {
      seen.add(e.norm);
      uniqueEntries.push(e);
    }
  }
  uniqueEntries.sort((a, b) => b.norm.length - a.norm.length);

  return { exactMap, uniqueEntries };
}

/**
 * Resolve activity key for a row.
 * If phraseLookup is provided, maps via exact or longest-phrase containment;
 * otherwise returns normalized lowercase text.
 */
function resolveActivityKey(primaryText, fallbackText, phraseLookup) {
  const pNorm = normalizePhrase(primaryText);
  const fNorm = normalizePhrase(fallbackText);
  if (!pNorm && !fNorm) return '';

  if (!phraseLookup) {
    return pNorm || fNorm;
  }

  const { exactMap, uniqueEntries } = phraseLookup;

  // 1. Exact match on primary + fallback combined, or primary alone
  if (pNorm && fNorm) {
    const combined = `${fNorm} ${pNorm}`;
    if (exactMap.has(combined)) return exactMap.get(combined).groupKey;
  }
  if (pNorm && exactMap.has(pNorm)) {
    return exactMap.get(pNorm).groupKey;
  }

  // 2. If primaryText is generic (e.g. "Rehabilitasi" / "Pembangunan") and fallbackText has more detail,
  // try matching combined or fallbackText
  if (fNorm && exactMap.has(fNorm)) {
    // Check if primaryText modifies action (e.g. Nama Kegiatan: "Pembangunan / Rehab Perpustakaan", Detail: "Rehabilitasi")
    const combined = `${pNorm} ${fNorm}`;
    for (const e of uniqueEntries) {
      if (combined.includes(e.norm)) return e.groupKey;
    }
    return exactMap.get(fNorm).groupKey;
  }

  // 3. Longest phrase containment in primaryText, then combined
  if (pNorm) {
    for (const e of uniqueEntries) {
      if (pNorm.includes(e.norm)) return e.groupKey;
    }
  }
  if (fNorm) {
    const combined = `${pNorm} ${fNorm}`.trim();
    for (const e of uniqueEntries) {
      if (combined.includes(e.norm)) return e.groupKey;
    }
  }

  return pNorm || fNorm;
}

/**
 * Apply strikethrough + source column to target workbook buffer using ExcelJS,
 * cloning cell.style to avoid mutating shared styles across rows.
 */
async function applySandingToWorkbookBuffer(targetBuffer, options) {
  const {
    processAllSheets,
    sheetName,
    headerRowIndex = 0,
    targetKeyCols1 = [],
    targetKeyCol2 = -1,
    targetRegionMode = 'none', // 'none' | 'sheet_name' | 'col:<idx>'
    refByRegion,
    globalRefs,
    phraseLookup,
    entityMatchMode = 'flexible', // 'flexible' | 'exact'
    previewOnly = false,
  } = options;

  const wbOut = new ExcelJS.Workbook();
  await wbOut.xlsx.load(targetBuffer);

  const sheetsToProcess = processAllSheets
    ? wbOut.worksheets
    : wbOut.worksheets.filter(ws => ws.name === sheetName);

  const headerRowNum = parseInt(headerRowIndex, 10) + 1;
  let totalRowsScanned = 0;
  let totalMatched = 0;
  const matchBySource = {};
  const samples = [];

  for (const ws of sheetsToProcess) {
    const sheetRegionKey = normRegion(ws.name);
    const lastCol = ws.columnCount;
    const sourceColIdx = lastCol + 1;

    if (!previewOnly) {
      const headerRow = ws.getRow(headerRowNum);
      const srcHeaderCell = headerRow.getCell(sourceColIdx);
      const refHeaderStyle = headerRow.getCell(1).style
        ? JSON.parse(JSON.stringify(headerRow.getCell(1).style))
        : {};
      refHeaderStyle.font = { ...(refHeaderStyle.font || {}), bold: true };
      srcHeaderCell.value = 'SUMBER DATA SANDINGAN';
      srcHeaderCell.style = refHeaderStyle;
      ws.getColumn(sourceColIdx).width = 60;
    }

    ws.eachRow((row, rowNumber) => {
      if (rowNumber <= headerRowNum) return;

      const key2Val = targetKeyCol2 >= 0 ? row.getCell(targetKeyCol2 + 1).value : null;
      const key2Str = key2Val !== null && key2Val !== undefined ? String(key2Val).trim() : '';
      if (!key2Str) return;

      totalRowsScanned++;
      const targetActKey = resolveActivityKey(key2Str, '', phraseLookup);
      if (!targetActKey) return;

      const key1Parts = [];
      for (const colIdx of targetKeyCols1) {
        const val = row.getCell(colIdx + 1).value;
        if (val !== null && val !== undefined) {
          const s = String(val).trim();
          if (s) key1Parts.push(s);
        }
      }
      if (key1Parts.length === 0) return;

      const normParts = key1Parts.map(normalizeEntityText).filter(Boolean);
      const normText = normParts.join(' | ');
      const compactText = normParts.map(p => p.replace(/\s+/g, '')).join('|');
      const exactSet = new Set(key1Parts.map(s => s.toLowerCase()));

      // Determine candidate pool by region (fallback to globalRefs if no source mapped a region column)
      const hasMappedRegions = refByRegion.size > 1 || (refByRegion.size === 1 && !refByRegion.has(''));
      let pool = globalRefs;
      if (hasMappedRegions) {
        if (targetRegionMode === 'sheet_name') {
          pool = refByRegion.get(sheetRegionKey) || [];
        } else if (targetRegionMode.startsWith('col:')) {
          const rColIdx = parseInt(targetRegionMode.slice(4), 10);
          const rVal = row.getCell(rColIdx + 1).value;
          const rKey = normRegion(rVal);
          pool = refByRegion.get(rKey) || refByRegion.get(sheetRegionKey) || [];
        }
      }

      const matchedRefs = [];
      for (const ref of pool) {
        if (ref.activityKey !== targetActKey) continue;
        if (entityMatchMode === 'exact') {
          if (exactSet.has(ref.entityLower) || normParts.includes(ref.entityNorm)) {
            matchedRefs.push(ref);
          }
        } else {
          if (matchEntityContiguous(ref.variants, normText, compactText)) {
            matchedRefs.push(ref);
          }
        }
      }

      if (matchedRefs.length > 0) {
        totalMatched++;
        const sourceTexts = [];
        const seenSrc = new Set();

        for (const m of matchedRefs) {
          matchBySource[m.sourceLabel] = (matchBySource[m.sourceLabel] || 0) + 1;
          const desc = `${m.sourceLabel} (${m.sheetName} Baris ${m.rowNum}: ${m.entityRaw} - ${m.activityRaw})`;
          if (!seenSrc.has(desc)) {
            seenSrc.add(desc);
            sourceTexts.push(desc);
          }
        }

        if (!previewOnly) {
          for (let c = 1; c <= lastCol; c++) {
            const cell = row.getCell(c);
            const clonedStyle = cell.style ? JSON.parse(JSON.stringify(cell.style)) : {};
            clonedStyle.font = { ...(clonedStyle.font || {}), strike: true };
            cell.style = clonedStyle;
          }
          const srcCell = row.getCell(sourceColIdx);
          srcCell.value = sourceTexts.join(' ; ');
          srcCell.style = { font: { name: 'Calibri', size: 10, color: { argb: 'FFB91C1C' } } };
        }

        if (samples.length < 100) {
          samples.push({
            sheet: ws.name,
            rowNumber,
            entityPreview: key1Parts[0].slice(0, 80),
            activity: key2Str,
            sources: sourceTexts,
          });
        }
      }
    });
  }

  if (previewOnly) {
    return {
      totalRowsScanned,
      totalMatched,
      matchBySource,
      samples,
    };
  }

  const outBuffer = await wbOut.xlsx.writeBuffer();
  return {
    totalRowsScanned,
    totalMatched,
    matchBySource,
    buffer: Buffer.from(outBuffer),
  };
}

module.exports = {
  normRegion,
  normalizePhrase,
  normalizeEntityText,
  buildEntityVariants,
  matchEntityContiguous,
  buildPhraseLookup,
  resolveActivityKey,
  applySandingToWorkbookBuffer,
};
