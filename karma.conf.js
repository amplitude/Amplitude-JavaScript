const { randomUUID } = require('node:crypto');

// Karma's launcher still uses the Sauce Connect 4 option name. Keep its
// shared tunnel and cleanup logic while passing the v5 name to both clients.
function createSauceConnect(emitter, logger) {
  const [, SauceConnect] = require('karma-sauce-launcher').SauceConnect;
  const service = new SauceConnect(emitter, logger);
  return {
    establishTunnel(options, { tunnelIdentifier, ...connectOptions }) {
      const sauceOptions = options.capabilities['sauce:options'];
      sauceOptions.tunnelName = tunnelIdentifier;
      delete sauceOptions.tunnelIdentifier;
      return service.establishTunnel(options, { ...connectOptions, tunnelName: tunnelIdentifier });
    },
  };
}

module.exports = function(config) {
  const customLaunchers = {
    sauce_ie_8: {
      base: 'SauceLabs',
      browserName: 'internet explorer',
      platformName: 'Windows 7',
      browserVersion: '8'
    },
    sauce_ie9: {
      base: 'SauceLabs',
      browserName: 'internet explorer',
      platformName: 'Windows 7',
      browserVersion: '9.0'
    },
    sauce_edge: {
      base: 'SauceLabs',
      browserName: 'MicrosoftEdge',
      browserVersion: 'latest',
      platformName: 'Windows 10',
    },
    sauce_chrome_windows: {
      base: 'SauceLabs',
      browserName: 'chrome',
      browserVersion: 'latest',
      platformName: 'Windows 10',
    },
    sauce_safari_sierra: {
      base: 'SauceLabs',
      browserName: 'safari',
      browserVersion: 'latest',
      platformName: 'macOS 10.12',
    },
  };

  config.set({
    plugins: ['karma-*', { SauceConnect: ['factory', createSauceConnect] }],
    sauceLabs: {
      testName: 'Amplitude JavaScript SDK',
      region: process.env.SAUCE_REGION || 'us',
      tunnelIdentifier: `amplitude-js-${randomUUID()}`,
    },
    preprocessors: {
      '**/*.js': ['sourcemap']
    },
    frameworks: ['mocha', 'chai'],
    // files: ['amplitude-snippet.min.js', 'build/snippet-tests.js', 'build/tests.js'], @TODO: Fix flaky build/snippet-tests.js and re-enable
    files: ['amplitude-snippet.min.js', 'build/tests.js'],
    reporters: ['mocha', 'saucelabs'],
    port: 9876,  // karma web server port
    colors: true,
    logLevel: config.LOG_INFO,
    customLaunchers,
    captureTimeout: 120000,
    browsers: ['ChromeHeadless'],
    // browsers: ['sauce_chrome_windows', 'sauce_edge', 'sauce_safari_sierra'],
    autoWatch: false,
    singleRun: true,
    // singleRun: false, // Karma captures browsers, runs the tests and exits
    concurrency: 4,
  })
}
