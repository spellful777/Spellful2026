export interface ShadowPractice {
  title: string;
  invitation: string;
  example: string;
  questions: [string, string, string];
  starters: [string, string, string];
}

export const shadowPractices: ShadowPractice[] = [
  {
    title: "When yes costs you",
    invitation: "Boundaries & belonging",
    example:
      "You agree to help on Saturday. Later, you catch yourself hoping the plans fall through.",
    questions: [
      "When did a yes come out before you had time to check what you wanted?",
      "What did saying yes make easier in that moment? What did it cost you afterward?",
      "What could you say next time to give yourself a little time to decide?",
    ],
    starters: ["I said yes when…", "It mattered to me that…", "Let me check…"],
  },
  {
    title: "The voice after a mistake",
    invitation: "Meeting your inner critic",
    example:
      "You send an email with a typo. Hours later, you’re still talking to yourself about it.",
    questions: [
      "Think of a small mistake. What exact words did you say to yourself afterward?",
      "If a friend made that same mistake, what detail would you take into account for them?",
      "What sentence could you actually believe that leaves room to learn?",
    ],
    starters: [
      "The first thing I said was…",
      "For a friend, I’d remember…",
      "I can take care of this by…",
    ],
  },
  {
    title: "What envy points toward",
    invitation: "Comparison & desire",
    example:
      "A friend shares good news. You’re happy for them, and a part of you aches for something similar.",
    questions: [
      "When someone else had something you wanted, which part of it stayed with you?",
      "If nobody could see or applaud it, what would you still want for yourself?",
      "What small piece of that experience could you make room for this week?",
    ],
    starters: [
      "The part I kept thinking about was…",
      "For me, it would feel like…",
      "I could set aside…",
    ],
  },
  {
    title: "A reaction worth hearing",
    invitation: "Irritation & unmet needs",
    example:
      "A meeting runs ten minutes late. You hear the edge in your voice before you know what you need.",
    questions: [
      "Pick a manageable moment of irritation. What happened just before you felt it?",
      "Was there a need, a limit, or something genuinely unfair that you wanted acknowledged?",
      "What request or action would honor that need, if it feels safe to try?",
    ],
    starters: [
      "I noticed the shift when…",
      "What mattered to me was…",
      "One thing within reach is…",
    ],
  },
  {
    title: "Let a strength be seen",
    invitation: "Confidence & hidden gifts",
    example:
      "Someone compliments something you made. You point out a flaw before you let yourself enjoy it.",
    questions: [
      "What compliment have you been quick to explain away?",
      "What feels vulnerable about letting that compliment be true?",
      "Where could you give this strength a little more room, even just for yourself?",
    ],
    starters: [
      "Someone noticed that I…",
      "If I owned that, I wonder…",
      "I’d like to try…",
    ],
  },
  {
    title: "After you go quiet",
    invitation: "Patterns in relationships",
    example:
      "A conversation changes direction. You still have something to say, but you tuck it away.",
    questions: [
      "When did you recently go quiet even though you had something to say?",
      "What did silence offer you then? What would have helped you feel heard?",
      "If you could choose your next move freely, would you speak, write, wait, or keep a boundary?",
    ],
    starters: [
      "What I kept to myself was…",
      "Staying quiet gave me…",
      "The choice that feels like mine is…",
    ],
  },
];
export const shadowLibraryPath = "/grimoire?view=entries&type=shadow-work";
