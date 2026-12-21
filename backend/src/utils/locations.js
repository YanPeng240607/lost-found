const locations = require('../../../shared/locations.json');
const OTHER_LOCATION = 'OTHER';
const locationByCode = new Map(locations.map((location) => [location.code, location]));

function normalizeText(value) {
  return (value ?? '').normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' ');
}

const aliases = locations.filter(({ code }) => code !== OTHER_LOCATION)
  .flatMap(({ code, name, aliases }) => [name, ...aliases].map((alias) => ({ code, text: normalizeText(alias) })))
  .sort((left, right) => right.text.length - left.text.length);

function inferLocation(place) {
  const normalized = normalizeText(place);
  let match;
  for (const alias of aliases) {
    if (match && alias.text.length < match.text.length) break;
    if (!normalized.includes(alias.text)) continue;
    if (match && match.code !== alias.code) return OTHER_LOCATION;
    match = alias;
  }
  return match?.code ?? OTHER_LOCATION;
}

module.exports = { locations, locationByCode, OTHER_LOCATION, normalizeText, inferLocation };
