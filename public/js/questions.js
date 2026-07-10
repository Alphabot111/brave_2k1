(function () {
  const slides = Array.from(document.querySelectorAll('.question-slide'));
  const prevBtn = document.getElementById('prevBtn');
  const nextBtn = document.getElementById('nextBtn');
  const progressFill = document.getElementById('progressFill');
  const progressText = document.getElementById('progressText');
  const questionCard = document.getElementById('questionCard');
  const total = slides.length;
  let current = 0;

  let initialAnswers = {};
  try {
    initialAnswers = JSON.parse(questionCard.dataset.answers || '{}');
  } catch (e) {
    initialAnswers = {};
  }
  const answers = Object.assign({}, initialAnswers);

  function currentInput(index) {
    return slides[index].querySelector('.question-input');
  }

  function isAnswered(index) {
    const el = currentInput(index);
    return el && el.value.trim().length > 0;
  }

  function updateProgress() {
    const pct = Math.round(((current + 1) / total) * 100);
    progressFill.style.width = pct + '%';
    progressText.textContent = current + 1;
  }

  function updateNextState() {
    nextBtn.disabled = !isAnswered(current);
  }

  function showSlide(index) {
    slides.forEach((s, i) => { s.hidden = i !== index; });
    prevBtn.disabled = index === 0;
    nextBtn.textContent = index === total - 1 ? 'Finish' : 'Next';
    updateProgress();
    updateNextState();
    currentInput(index).focus({ preventScroll: true });
  }

  let saveTimers = {};
  function autosave(qid, value) {
    answers[qid] = value;
    clearTimeout(saveTimers[qid]);
    saveTimers[qid] = setTimeout(() => {
      const indicator = document.querySelector(`[data-indicator="${qid}"]`);
      fetch('/questions/answer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ questionId: qid, answer: value }),
      })
        .then((r) => r.json())
        .then((data) => {
          if (indicator) {
            indicator.textContent = data.ok ? 'Saved' : 'Could not save';
            setTimeout(() => { if (indicator) indicator.textContent = '\u00A0'; }, 1500);
          }
        })
        .catch(() => {
          if (indicator) indicator.textContent = 'Could not save (offline?)';
        });
    }, 500);
  }

  slides.forEach((slide) => {
    const input = slide.querySelector('.question-input');
    const qid = slide.dataset.id;
    input.addEventListener('input', () => {
      updateNextState();
      autosave(qid, input.value);
    });
  });

  prevBtn.addEventListener('click', () => {
    if (current > 0) {
      current -= 1;
      showSlide(current);
    }
  });

  nextBtn.addEventListener('click', () => {
    if (nextBtn.disabled) return;
    if (current < total - 1) {
      current += 1;
      showSlide(current);
    } else {
      nextBtn.disabled = true;
      nextBtn.textContent = 'Saving...';
      fetch('/questions/complete', { method: 'POST' })
        .then((r) => r.json())
        .then((data) => {
          if (data.ok) {
            window.location.href = data.redirect || '/love-letter';
          } else {
            nextBtn.disabled = false;
            nextBtn.textContent = 'Finish';
            alert(data.error || 'Something went wrong. Please try again.');
          }
        })
        .catch(() => {
          nextBtn.disabled = false;
          nextBtn.textContent = 'Finish';
          alert('Network error. Please try again.');
        });
    }
  });

  showSlide(current);
})();
