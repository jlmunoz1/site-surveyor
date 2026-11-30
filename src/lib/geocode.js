// Turns a typed address into a lat/lng with free, no-API-key geocoders
// (OpenStreetMap's Nominatim, then Photon as a fuzzier fallback),
// consistent with the no-key satellite basemap used in the georeferencing
// tool. Also understands pasted coordinates and Google Maps links, so a
// location found in Google Maps can be dropped straight in when the
// address text itself won't geocode.
//
// Nominatim's usage policy (https://operations.osmfoundation.org/policies/nominatim/)
// asks for a low request rate and an identifying User-Agent/Referer.
// Browsers won't let JS set a custom User-Agent header, but they do
// send the page's Referer automatically, which is what Nominatim's
// policy actually checks for browser-based usage. This is fine for
// occasional, human-triggered lookups (someone typing in an address
// and clicking "Locate") — it is not meant for bulk/automated geocoding.

const inRange = (lat, lng) =>
  Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180

// Short Google links (maps.app.goo.gl, goo.gl/maps) only redirect to the
// real URL on Google's servers; a browser can't read the destination
// without being blocked by CORS, so they can't be decoded here.
export function isShortMapsLink(text) {
  return /(?:maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(text || '')
}

// Pulls a lat/lng out of pasted text. Accepts:
//   • plain coordinates:   36.1234, -115.1234   (what Google Maps copies
//                          when you right-click a spot and click the numbers)
//   • a full Google Maps URL (the dropped pin, or the map-center "@lat,lng")
//   • ?q=lat,lng / ?ll=lat,lng style links
// Returns { lat, lng } or null when nothing coordinate-like is found.
export function parseCoordinates(input) {
  let text = (input || '').trim()
  if (!text) return null
  try { text = decodeURIComponent(text) } catch (_) { /* leave as typed */ }

  const num = '(-?\\d{1,3}(?:\\.\\d+)?)'
  const patterns = [
    new RegExp(`!3d${num}!4d${num}`),                                  // the actual pin in a Maps place URL
    new RegExp(`@${num},${num}`),                                      // map center in a Maps URL
    new RegExp(`[?&](?:q|ll|query|destination|center)=${num}[,+\\s]+${num}`), // ?q=lat,lng
    new RegExp(`^${num}\\s*[,;\\s]\\s*${num}$`),                       // just "lat, lng"
  ]
  for (const re of patterns) {
    const m = text.match(re)
    if (m) {
      const lat = parseFloat(m[1]); const lng = parseFloat(m[2])
      if (inRange(lat, lng)) return { lat, lng }
    }
  }
  return null
}

async function nominatim(query) {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Geocoding service returned ${res.status}`)
  const results = await res.json()
  if (!results || results.length === 0) return null
  return { lat: parseFloat(results[0].lat), lng: parseFloat(results[0].lon) }
}

// Photon (also OpenStreetMap data, but a different engine) tolerates
// missing commas, missing street suffixes ("Ione" vs "Ione Street") and
// typos far better than Nominatim does.
async function photon(query) {
  const url = `https://photon.komoot.io/api/?limit=1&q=${encodeURIComponent(query)}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Geocoding service returned ${res.status}`)
  const data = await res.json()
  const f = data && data.features && data.features[0]
  if (!f || !f.geometry || !Array.isArray(f.geometry.coordinates)) return null
  const [lng, lat] = f.geometry.coordinates
  return inRange(lat, lng) ? { lat, lng } : null
}

// "2320 Ione Las Vegas NV" -> "2320 Ione, Las Vegas, NV, USA"-ish variants.
// We can't know where the street ends and the city begins in free text, so
// we just clean it up (periods, doubled spaces, a bare trailing state code)
// and add the country, which helps both engines pick the right place.
function cleanAddress(raw) {
  return raw.replace(/\./g, ' ').replace(/\s+/g, ' ').replace(/\s*,\s*/g, ', ').trim()
}

export async function geocodeAddress(address) {
  const trimmed = (address || '').trim()
  if (!trimmed) return { lat: null, lng: null, approximate: false, error: new Error('No address provided.') }

  // Coordinates / Google Maps link typed or pasted in place of an address.
  const direct = parseCoordinates(trimmed)
  if (direct) return { ...direct, approximate: false, error: null }
  if (isShortMapsLink(trimmed)) {
    return { lat: null, lng: null, approximate: false, error: new Error("Short Google Maps links can't be read here — open the link, then copy the coordinates (right-click the spot in Google Maps and click the numbers) or the full URL from the address bar.") }
  }

  const cleaned = cleanAddress(trimmed)
  const withCountry = /\b(usa|united states)\b/i.test(cleaned) ? cleaned : `${cleaned}, USA`
  // Same address without the leading house number — lands on the street
  // when the exact number isn't mapped. Flagged as approximate.
  const streetOnly = withCountry.replace(/^\s*\d+[A-Za-z]?(?:-\d+)?\s+/, '')
  const attempts = [
    { run: () => nominatim(trimmed), approximate: false },
    { run: () => nominatim(withCountry), approximate: false },
    { run: () => photon(withCountry), approximate: false },
  ]
  if (streetOnly !== withCountry) {
    attempts.push(
      { run: () => photon(streetOnly), approximate: true },
      { run: () => nominatim(streetOnly), approximate: true },
    )
  }

  let lastError = null
  let failed = 0
  for (const a of attempts) {
    try {
      const hit = await a.run()
      if (hit) return { ...hit, approximate: a.approximate, error: null }
    } catch (err) {
      lastError = err
      failed += 1
    }
  }
  // Every lookup blew up (offline, blocked, service down) — report that
  // rather than blaming the address.
  if (failed === attempts.length && lastError) {
    return { lat: null, lng: null, approximate: false, error: lastError }
  }
  return { lat: null, lng: null, approximate: false, error: new Error("Couldn't find that address — try adding the street type, city and state, or use \"Set pin\" to paste a location from Google Maps.") }
}
