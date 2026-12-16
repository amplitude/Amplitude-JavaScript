const { statSync } = require('node:fs');
const { glob, globSync, hasMagic } = require('glob');

// The legacy API accepts native Windows paths from Karma and rimraf.
function globOptions(options) {
  return { windowsPathsNoEscape: process.platform === 'win32', ...options };
}

function legacyGlob(pattern, options, callback) {
  glob(pattern, globOptions(options)).then((paths) => callback(null, paths.sort()), callback);
}

legacyGlob.sync = (pattern, options) => globSync(pattern, globOptions(options)).sort();
legacyGlob.hasMagic = hasMagic;

// Karma reads the matches and mtimes from the legacy synchronous Glob constructor.
legacyGlob.Glob = class Glob {
  constructor(pattern, options) {
    this.found = legacyGlob.sync(pattern, options);
    this.statCache = Object.fromEntries(this.found.map((path) => [path, statSync(path)]));
  }
};

module.exports = legacyGlob;
