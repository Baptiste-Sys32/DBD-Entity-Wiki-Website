// The item API drops list markup, which joins neighbouring sentences
// ("Secret.Does not stack"). Put the missing space back. Dotted names such as
// S.T.A.R.S. and decimals such as 0.5 are left alone.
function separateSentences(text) {
  return String(text || '')
    .replace(/(?<=[a-z0-9%)”"’])([.!?:])(?=[A-Z])/g, '$1 ')
    .replace(/(?<=[a-z][.!?])(?=\d)/g, ' ')
    .replace(/\b(seconds|meters)(?=[A-Z][a-z])/g, '$1. ');
}

module.exports = { separateSentences };
