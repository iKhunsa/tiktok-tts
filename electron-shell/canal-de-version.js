'use strict';

// Canal de una version segun su etiqueta: 1.2.0-alpha.3 -> alpha, 1.2.0-beta.1 -> beta, 1.2.0 -> stable.
function canalDeVersion(version) {
  const v = String(version || '');
  if (/-alpha\./.test(v)) return 'alpha';
  if (/-beta\./.test(v)) return 'beta';
  return 'stable';
}

module.exports = { canalDeVersion };
