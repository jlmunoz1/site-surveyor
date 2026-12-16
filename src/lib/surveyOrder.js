// Ordering and naming helpers for surveys (one survey = one floor plan).
//
// Surveys are ordered by building name, then by floor number, then by
// name. Building and floor come from the survey's own Building / Floor
// fields when filled in; when they're blank we make a best guess from
// the name (the PDF importer names pages like "200 Building — Floor 2"),
// so existing surveys sort sensibly before anyone has typed anything.

const NATURAL = { numeric: true, sensitivity: 'base' }

// "200 Building — Floor 2", "Main - Level 3", "West Wing, 2nd Floor",
// "North: B1" ... -> { building, floor }. Empty strings when not found.
export function parseNameParts(name) {
  // Drop a trailing state / care-level tag like "/IL" or "(AL)" first so it
  // doesn't get in the way. (Only used for guessing; the name is untouched.)
  const n = (name || '').trim().replace(/\s*[\/(]\s*[A-Za-z]{2}\s*\)?\s*$/, '').trim()

  // "200 Building — Floor 2", "Main - Level 3", "North: B1"
  let m = n.match(/^(.*?)\s*[—–\-,:]\s*(?:floor|level|lvl|fl)\.?\s*([A-Za-z]?\d+[A-Za-z]?|ground|basement|roof|g|b)\s*$/i)
  if (m) return { building: m[1].trim(), floor: m[2].trim() }
  // "West Wing, 2nd Floor"
  m = n.match(/^(.*?)\s*[—–\-,:]\s*(\d+)(?:st|nd|rd|th)\s+floor\s*$/i)
  if (m) return { building: m[1].trim(), floor: m[2].trim() }
  // "Oakwood 6th Floor", "Beechwood 1st Floor", and typos like "Oakwood 5h Foor"
  m = n.match(/^(.*?)[\s,\-–—:]+(\d+)\s*(?:st|nd|rd|th|h)?\s*f[lo]{1,3}r?\b/i)
  if (m && m[1].trim()) return { building: m[1].trim(), floor: m[2].trim() }
  // "Main Floor 2", "Main Level 2"
  m = n.match(/^(.*?)\s+(?:floor|level)\s+([A-Za-z]?\d+)\s*$/i)
  if (m && m[1].trim()) return { building: m[1].trim(), floor: m[2].trim() }
  // "Oakwood Basement", "Maplewood Roof", "Elm Ground Floor"
  m = n.match(/^(.*?)\s+(basement|ground(?:\s+floor)?|lower\s+level|roof(?:top)?)\s*$/i)
  if (m && m[1].trim()) return { building: m[1].trim(), floor: m[2].trim() }
  return { building: '', floor: '' }
}

export function getBuilding(survey) {
  return ((survey && survey.building) || '').trim() || parseNameParts(survey && survey.name).building
}

export function getFloorText(survey) {
  return ((survey && survey.floor) || '').trim() || parseNameParts(survey && survey.name).floor
}

// Turns what someone typed for a floor into a number to sort by, or null
// when it can't be read. Basements sort below ground, roofs above
// everything: B2 < B1 < G < 1 < 2 < ... < Roof.
export function floorRank(text) {
  const t = (text || '').trim().toLowerCase()
  if (!t) return null
  if (/^(roof|rooftop|penthouse|ph|r)$/.test(t)) return 1000
  if (/^(g|gf|ground|ground floor|main|lobby|street)$/.test(t)) return 0
  if (/^(basement|lower level|lower|ll|cellar)$/.test(t)) return -1
  let m = t.match(/^(?:b|sub)\s*-?\s*(\d+)$/)
  if (m) return -parseInt(m[1], 10)
  m = t.match(/-?\d+(?:\.\d+)?/)
  if (m) return parseFloat(m[0])
  return null
}

export function compareSurveys(a, b) {
  const ba = getBuilding(a), bb = getBuilding(b)
  // Surveys with no building at all go after the ones that have one.
  if (ba && !bb) return -1
  if (!ba && bb) return 1
  const byBuilding = ba.localeCompare(bb, undefined, NATURAL)
  if (byBuilding) return byBuilding

  const fa = floorRank(getFloorText(a)), fb = floorRank(getFloorText(b))
  if (fa !== null && fb === null) return -1
  if (fa === null && fb !== null) return 1
  if (fa !== null && fb !== null && fa !== fb) return fa - fb

  return (a.name || '').localeCompare(b.name || '', undefined, NATURAL)
}

export function sortSurveys(list) {
  return [...list].sort(compareSurveys)
}

// "2" -> "Floor 2"; "B1" / "Basement" / "Roof" are shown as typed.
export function formatFloor(floor) {
  const f = (floor || '').trim()
  if (!f) return ''
  return /^-?\d+(\.\d+)?$/.test(f) ? `Floor ${f}` : f
}

// Name a survey from its building and floor: "200 Building — Floor 2".
export function suggestName(building, floor) {
  return [(building || '').trim(), formatFloor(floor)].filter(Boolean).join(' — ')
}
