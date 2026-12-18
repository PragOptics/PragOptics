// src/runtime/startWatch.js
//
// Tells the start guard (src/runtime/startGuard.js) how the start ended: importing the module index.html starts gives
// back that same module, settled when its own evaluation is, every awaited step included (finished, or failed). No clock.
// Loaded as a module right after bootstrap.js; if this file itself fails to load, the guard never hears and changes
// nothing. Tests: tests/start-guard.test.mjs.
window.__pragStartGuard?.watch(import('./bootstrap.js'));
