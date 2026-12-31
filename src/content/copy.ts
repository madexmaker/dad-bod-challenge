// App copy. Voice rules: brotherly and blunt, never shaming. Contractions.
// No em or en dashes anywhere (a test enforces it). Never comment on a man's body.

export const COPY = {
  brand: 'THE 42',
  tagline: 'Dad bod to father figure',
  pitch: 'A 6-week physical reset to start the year right. 42 days to turn the dad bod into a father figure.',
  pillars: [
    'Daily reps that climb every two weeks.',
    'One Bible chapter a day.',
    'Fuel rules and a squad of 5.',
    'One miss a week. Never two in a row.',
    'No makeups. A missed day is missed.',
    'Pick your goal. Hit it, and your $100 comes back.',
  ],
  loading: 'Warming up…',

  signIn: {
    heading: 'Step up.',
    intro: 'Sign in with your email. We\'ll send a 6-digit code. No passwords, no excuses.',
    introGoogle: 'One tap with Google, or any email and a 6-digit code. No passwords, no excuses.',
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
    privacy: 'Your email, age, weight and body fat stay between you and the admins. Your squad sees your name, church, check-ins and goal progress.',
    baselineIntro: 'Pick one. You test it every Sunday, and your captain confirms it on Day 42. Hit it and keep the miss rules, and your $100 comes back.',
    goalHelper: 'Just for bragging rights. Hit it and you get called up at the Finale.',
    commit: 'I\'m in. 42 days. I won\'t drift, and I won\'t let my squad drift.',
    button: 'Lock it in',
  },

  today: {
    countsTag: 'Counts for $100',
    bonusTag: 'Bonus',
    feelPlaceholder: 'One honest word. How are you really doing?',
    notePlaceholder: 'Anything for the squad?',
    post: 'Report in',
    update: 'Update my check-in',
    postedCounts: 'Posted. Today counts. Same time tomorrow.',
    postedNotYet: 'Posted. Finish your reps by 9pm or today doesn\'t count.',
    postedLate: 'Posted after 9pm. Today won\'t count, but your squad sees you.',
    missedYesterday: 'You missed yesterday. That was this week\'s miss. One miss is a stumble. Two is a pattern. Not today.',
    weekMissUsed: 'You\'ve used this week\'s miss. No makeups, no second chances until Monday. Hit every day.',
    outOfMoney: 'You\'re out of the money, but not out of the 42. Keep posting.',
    notSetHeading: 'Get ready.',
    notSet: 'Day 1 isn\'t set yet. Don\'t wait on it. Water is your only drink starting now.',
    before: (date: string) => `Day 1 is ${date}. Do a test set of push-ups today and know your number.`,
    doneKept: 'You kept your word. All 42.',
    doneOut: 'You didn\'t quit. That counts.',
  },

  pay: {
    heading: 'Pay your $100',
    body: 'Pay $104 through PayPal, with a PayPal account or a card: your $100 plus $4 to cover PayPal\'s fee. An admin marks you paid once it arrives, usually within a day.',
    rule: 'Hit your goal and keep the miss rules, and your $100 comes back after Day 42. If not, it goes to a local charity.',
    button: 'Pay with PayPal',
    paid: 'Your $100 is in. Now go earn it back.',
  },
  stats: {
    finalTitle: 'Final results',
    heading: 'The 42',
    sub: 'Every man, every church, one standard.',
    before: (n: number) => `${n} ${n === 1 ? 'man has' : 'men have'} stepped up so far. Who are you bringing?`,
    today: (hit: number, men: number) => hit >= men && men > 0
      ? 'Every man has hit today. That\'s the standard.'
      : `${hit} of ${men} men have hit today. Don\'t be the one who drifts.`,
    rate: 'Hit rate so far',
    chartTitle: 'Men who hit, day by day',
  },

  squad: {
    goalsPrivate: 'Only your squad sees these. Weight shows as pounds lost. Day 42 results go on the final leaderboard.',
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
    onTrack: (n: number) => `On track. ${n} more ${n === 1 ? 'day' : 'days'} to bring your $100 home. Don\'t coast.`,
    kept: 'You\'ve hit 36. Now nail your Day 42 test and your $100 comes home.',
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
