/* Start: data status, the Plan screen, then the screen in the address bar. */
(async function () {
  'use strict';
  await window.Account.boot();
  window.LR.routeFromUrl();
  await window.Plan.boot();
  window.Tour?.loadCities?.();
})();
