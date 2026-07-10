(function () {
  const script = document.currentScript;
  const forceLogoutUrl = script.dataset.forceLogoutUrl;
  const buttons = document.querySelectorAll('.force-logout-btn');
  if (!buttons.length) return;

  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const userId = btn.dataset.userId;
      if (!confirm('Force log out this user now? Their session will be destroyed immediately.')) return;
      btn.disabled = true;
      const originalText = btn.textContent;
      btn.textContent = 'Ending session...';

      fetch(forceLogoutUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      })
        .then((r) => r.json())
        .then((data) => {
          if (data.ok) {
            window.location.reload();
          } else {
            btn.disabled = false;
            btn.textContent = originalText;
            alert(data.error || 'Could not force logout right now.');
          }
        })
        .catch(() => {
          btn.disabled = false;
          btn.textContent = originalText;
          alert('Network error. Please try again.');
        });
    });
  });
})();
