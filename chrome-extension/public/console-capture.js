/* eslint-disable */
(function () {
  var nonce = (document.currentScript && document.currentScript.getAttribute('data-vir-nonce')) || '';
  if (window.__virConsolePatched) return;
  window.__virConsolePatched = true;

  var MAX_ENTRIES = 50;
  var MAX_MSG_LENGTH = 500;
  var entries = [];
  var requestEvent = 'vir-request-console-errors' + (nonce ? '-' + nonce : '');
  var responseEvent = 'vir-console-errors' + (nonce ? '-' + nonce : '');

  // Substrings that identify Chrome-level / third-party-extension noise we
  // don't want attached to bug reports.
  // - "Unchecked runtime.lastError" / "The message port closed": Chrome emits
  //   these when ANOTHER extension (not ours) mishandles runtime.sendMessage.
  // - "[Statsig]": Atlassian (Jira / Confluence / Compass) bundles the Statsig
  //   feature-flag SDK and warns about multi-instance setups that have nothing
  //   to do with the user's actual bug.
  var NOISE_SUBSTRINGS = [
    'Unchecked runtime.lastError:',
    'The message port closed before a response was received',
    '[Statsig]',
  ];
  var isNoise = function (msg) {
    for (var i = 0; i < NOISE_SUBSTRINGS.length; i++) {
      if (msg.indexOf(NOISE_SUBSTRINGS[i]) !== -1) return true;
    }
    return false;
  };

  var origError = console.error;
  var origWarn = console.warn;

  console.error = function () {
    try {
      var msg = Array.prototype.slice
        .call(arguments)
        .map(function (a) {
          try {
            return typeof a === 'string' ? a : JSON.stringify(a);
          } catch (e) {
            return String(a);
          }
        })
        .join(' ')
        .slice(0, MAX_MSG_LENGTH);
      if (!isNoise(msg)) {
        entries.push({ level: 'error', message: msg, timestamp: Date.now() });
        if (entries.length > MAX_ENTRIES) entries.shift();
      }
    } catch (e) {
      /* silently ignore capture failures */
    }
    return origError.apply(console, arguments);
  };

  console.warn = function () {
    try {
      var msg = Array.prototype.slice
        .call(arguments)
        .map(function (a) {
          try {
            return typeof a === 'string' ? a : JSON.stringify(a);
          } catch (e) {
            return String(a);
          }
        })
        .join(' ')
        .slice(0, MAX_MSG_LENGTH);
      if (!isNoise(msg)) {
        entries.push({ level: 'warn', message: msg, timestamp: Date.now() });
        if (entries.length > MAX_ENTRIES) entries.shift();
      }
    } catch (e) {
      /* silently ignore capture failures */
    }
    return origWarn.apply(console, arguments);
  };

  document.addEventListener(requestEvent, function () {
    document.dispatchEvent(
      new CustomEvent(responseEvent, {
        detail: JSON.stringify(entries),
      }),
    );
  });
})();
