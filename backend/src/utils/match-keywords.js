const { normalizeText } = require('./locations');

function splitKeywords(value) {
  const tokens = normalizeText(value).split(/[\s,，、;；。.！!？?:：/\\|()[\]【】\p{Quotation_Mark}]+/u);
  return [...new Set(tokens.filter(Boolean))];
}

module.exports = { splitKeywords };
