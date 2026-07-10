(function () {
  const script = document.currentScript;
  const statusUrl = script.dataset.statusUrl;
  const loginUrl = script.dataset.loginUrl;
  const POLL_MS = 8000;

  function check() {
    fetch(statusUrl, { credentials: 'same-origin' })
      .then((r) => {
        if (r.status === 401) {
          window.location.href = loginUrl;
          return;
        }
        return r.json();
      })
      .then((data) => {
        if (data && data.valid === false) {
          window.location.href = loginUrl;
        }
      })
      .catch(() => {
        // Network hiccup - ignore and try again on the next tick.
      });
  }

  setInterval(check, POLL_MS);
})();
