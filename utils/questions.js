// Each question has a unique id, section, prompt, and input type.
// type: "text" (short), "textarea" (long), "choice" (single choice)
const QUESTIONS = [
  // About You
  { id: 'about_1', section: 'About You', type: 'text', prompt: 'What name do you like being called by the people closest to you?' },
  { id: 'about_2', section: 'About You', type: 'textarea', prompt: 'How would you describe your personality in a few sentences?' },
  { id: 'about_3', section: 'About You', type: 'textarea', prompt: 'What does a genuinely good day look like for you?' },
  { id: 'about_4', section: 'About You', type: 'textarea', prompt: 'What are you most proud of about yourself?' },
  { id: 'about_5', section: 'About You', type: 'textarea', prompt: 'What is a dream or goal you are working toward right now?' },

  // Things You Love
  { id: 'love_1', section: 'Things You Love', type: 'textarea', prompt: 'What are a few small things that make you unreasonably happy?' },
  { id: 'love_2', section: 'Things You Love', type: 'text', prompt: 'What is your favorite way to spend a lazy weekend?' },
  { id: 'love_3', section: 'Things You Love', type: 'textarea', prompt: 'What kind of music, movies, or books do you love?' },
  { id: 'love_4', section: 'Things You Love', type: 'text', prompt: 'What is a place that feels special to you?' },

  // Things You Dislike
  { id: 'dislike_1', section: 'Things You Dislike', type: 'textarea', prompt: 'What is something that instantly puts you in a bad mood?' },
  { id: 'dislike_2', section: 'Things You Dislike', type: 'textarea', prompt: 'What is a quality in people you really cannot stand?' },
  { id: 'dislike_3', section: 'Things You Dislike', type: 'text', prompt: 'Is there a habit of your own you wish you could change?' },

  // About the Kind of Guy You Like
  { id: 'guy_1', section: 'About the Kind of Guy You Like', type: 'textarea', prompt: 'What qualities matter most to you in someone you would date?' },
  { id: 'guy_2', section: 'About the Kind of Guy You Like', type: 'textarea', prompt: 'What would make you feel truly appreciated in a relationship?' },
  { id: 'guy_3', section: 'About the Kind of Guy You Like', type: 'text', prompt: 'Is there a dealbreaker you will not compromise on?' },
  { id: 'guy_4', section: 'About the Kind of Guy You Like', type: 'textarea', prompt: 'How do you like to be supported when you are having a hard time?' },

  // About Me
  { id: 'me_1', section: 'About Me', type: 'textarea', prompt: 'What is something you already appreciate about me?' },
  { id: 'me_2', section: 'About Me', type: 'text', prompt: 'Is there something about me you are curious about but never asked?' },
  { id: 'me_3', section: 'About Me', type: 'textarea', prompt: 'What is a memory of us that stands out to you?' },

  // One Honest Question
  { id: 'honest_1', section: 'One Honest Question', type: 'textarea', prompt: 'Be completely honest: is there anything on your mind you have wanted to say to me but haven\'t?' },
];

function getSections() {
  const seen = [];
  for (const q of QUESTIONS) {
    if (!seen.includes(q.section)) seen.push(q.section);
  }
  return seen;
}

module.exports = { QUESTIONS, getSections };
