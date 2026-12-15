// App copy. Voice rules: brotherly and blunt, never shaming. Contractions.
// No em or en dashes anywhere (a test enforces it). Never comment on a man's body.

export const COPY = {
  brand: 'THE 42',
  tagline: 'Dad bod to father figure',

  signIn: {
    heading: 'Step up.',
    intro: 'Sign in with your email. We\'ll send you a 6-digit code. No passwords.',
    emailLabel: 'Your email',
    send: 'Send my code',
    codeLabel: 'The code from your email',
    verify: 'Sign in',
    resend: 'Send a new code',
    sentTo: (email: string) => `We sent a code to ${email}. It can take a minute.`,
  },

  join: {
    heading: 'Step up.',
    intro: '42 days. Daily reps that build every two weeks. Nutrition goals to help you excel. A squad that won\'t let you drift. Hold the standard and your $100 comes back.',
    subIntro: 'Every man starts somewhere. This is your Day 0. Be honest about where you are. That\'s where the climb begins.',
    privacy: 'Your email, age, weight and body fat stay between you and the admins. Your squad sees your name and church. That\'s it.',
    goalHelper: 'Hit it and you get called up at the Finale. Your $100 rides on showing up every day.',
    commit: 'I\'m in. 42 days. I won\'t drift, and I won\'t let my squad drift.',
    button: 'Lock it in',
  },

  today: {
    countsTag: 'Counts for $100',
    bonusTag: 'Bonus',
    feelPlaceholder: 'One honest word. How are you really doing?',
    notePlaceholder: 'Anything for the squad?',
    post: 'Post check-in',
    update: 'Update check-in',
    postedCounts: 'Posted. Today counts.',
    postedNotYet: 'Posted. Finish your reps by 9pm to count today.',
    postedLate: 'Posted after 9pm. Today won\'t count, but your squad sees you.',
    missedYesterday: 'You missed yesterday. Today is non-negotiable.',
    outOfMoney: 'You\'re out of the money, but not out of the 42. Keep posting.',
    notSet: 'Day 1 isn\'t set yet. Your admins are on it.',
    before: (date: string) => `Almost time. Day 1 is ${date}.`,
    doneKept: 'You kept your word.',
    doneOut: 'You didn\'t quit. That counts.',
  },

  squad: {
    unassigned: 'You\'re in. Your admins are building squads now. Keep posting your check-ins. They all count.',
    forming: (label: string, n: number) => `${label} is forming: ${n} of 3 men. You go live at 3. Keep posting.`,
    live: (label: string, n: number) => `${label}. ${n} of 5 men.`,
    commentPlaceholders: [
      'Encourage him. Or roast him, with grace.',
      'Lazarus got up after four days. Just saying.',
      'Iron sharpens iron. Say something.',
    ],
  },

  me: {
    onTrack: (n: number) => `On track. ${n} more ${n === 1 ? 'day' : 'days'} to keep your $100.`,
    kept: 'You\'ve hit 36. Your $100 is coming home. Finish strong.',
    out: 'Out of the money. Not out of the 42. Keep going.',
  },
};

export const NOTIFICATIONS: { key: string; label: string; detail: string; locked?: boolean }[] = [
  { key: 'day1', label: 'Day 1', detail: '6:00 am on Day 1' },
  { key: 'nudge', label: 'Daily nudge', detail: '6:00 pm, if you haven\'t hit yet' },
  { key: 'lastcall', label: 'Last call', detail: '8:30 pm, if you haven\'t hit yet. Always on.', locked: true },
  { key: 'missed', label: 'Missed yesterday', detail: '7:00 am, after a miss' },
  { key: 'phase', label: 'Phase up', detail: '6:00 am on Days 15 and 29' },
  { key: 'comment', label: 'New comment', detail: 'When someone comments on your check-in' },
  { key: 'squad', label: 'Added to a squad', detail: 'When you join a squad' },
  { key: 'recap', label: 'Weekly recap', detail: 'Email, Sundays at 5:00 pm' },
];
