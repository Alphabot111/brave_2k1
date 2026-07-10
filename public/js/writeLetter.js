(function () {
  const script = document.currentScript;
  const submitUrl = script.dataset.submitUrl;
  const autosaveUrl = script.dataset.autosaveUrl;
  const redirectTo = script.dataset.redirect;
  const deleteUrl = script.dataset.deleteUrl;

  const editor = document.getElementById('letterEditor');
  const charCount = document.getElementById('charCount');
  const status = document.getElementById('autosaveStatus');
  const submitBtn = document.getElementById('submitLetterBtn');
  const deleteBtn = document.getElementById('deleteLetterBtn');

  if (!editor) return;

  function updateCount() {
    if (charCount) charCount.textContent = editor.value.length;
  }
  updateCount();

  let saveTimer = null;
  function autosave() {
    if (!autosaveUrl) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      fetch(autosaveUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: editor.value }),
      })
        .then((r) => r.json())
        .then((data) => {
          if (status) {
            status.textContent = data.ok ? 'Saved' : 'Could not save';
            setTimeout(() => { if (status) status.textContent = '\u00A0'; }, 1500);
          }
        })
        .catch(() => { if (status) status.textContent = 'Could not save (offline?)'; });
    }, 700);
  }

  editor.addEventListener('input', () => {
    updateCount();
    autosave();
  });

  if (submitBtn) {
    submitBtn.addEventListener('click', () => {
      if (editor.value.trim().length === 0) {
        alert('Please write something first.');
        return;
      }
      submitBtn.disabled = true;
      const originalText = submitBtn.textContent;
      submitBtn.textContent = 'Saving...';
      fetch(submitUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: editor.value }),
      })
        .then((r) => r.json())
        .then((data) => {
          submitBtn.disabled = false;
          submitBtn.textContent = originalText;
          if (data.ok) {
            if (data.redirect) {
              window.location.href = data.redirect;
            } else if (redirectTo) {
              window.location.href = redirectTo;
            } else if (status) {
              status.textContent = 'Saved';
              setTimeout(() => { if (status) status.textContent = '\u00A0'; }, 1500);
            }
          } else {
            alert(data.error || 'Something went wrong. Please try again.');
          }
        })
        .catch(() => {
          submitBtn.disabled = false;
          submitBtn.textContent = originalText;
          alert('Network error. Please try again.');
        });
    });
  }

  if (deleteBtn && deleteUrl) {
    deleteBtn.addEventListener('click', () => {
      if (!confirm('Delete this letter permanently?')) return;
      fetch(deleteUrl, { method: 'POST' })
        .then((r) => r.json())
        .then((data) => {
          if (data.ok) window.location.reload();
          else alert('Could not delete the letter.');
        });
    });
  }
})();
