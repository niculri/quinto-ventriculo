// Every key the web keeps in localStorage or sessionStorage. The values are what browsers already hold: never rename one.
export const storageKeys = {
  theme: 'qv-theme',
  signInNext: 'qv-next',
  /** Who is signed in with the site's own login, to show the page at once; the session itself is in a cookie. */
  sessionUser: 'qv-user',
  /** Someone left and the API did not hear it: said again as soon as it answers. */
  leaving: 'qv-leaving',
  adminMode: 'qv-admin-mode',
  lastNote: 'qv-last-note',
  readingPlaces: 'qv-reading-places',
  tipThisVisit: 'qv-tip',
  tipsShown: 'qv-tips-shown',
  browserView: 'qv-browse',
  cardsHideAnswers: 'qv-cards-hide-answers',
  collapsedDecks: 'qv-anki-collapsed',
  homeHeight: 'qv-home-height',
  privacyAccepted: 'qv-privacy-accepted',
  plateView: 'qv-plate-view',
  curriculumProgressOff: 'qv-curriculum-progress-off',
  menuFolded: 'qv-menu-folded',
  reloadedAt: 'qv-reloaded-at',
  examDateHint: (nodeId: string) => `qv-exam-date:${nodeId}`,
  quizTab: (quizId: string) => `qv-quiz-tab:${quizId}`,
  quizDrafts: (quizId: string, sectionId: string) => `qv-quiz-drafts:${quizId}/${sectionId}`,
  /** What every one of `quizDrafts` starts with. */
  quizDraftsPrefix: 'qv-quiz-drafts:',
  /**
   * A test's steps not saved yet, by student, section and the saver that holds them (each page its own); what every
   * one of a test starts with, without the section.
   */
  quizWaiting: (owner: string, quizId: string, sectionId = '', keeper = '') =>
    `qv-quiz-waiting:${owner}:${quizId}/${sectionId ? `${sectionId}/${keeper}` : ''}`,
  demo: {
    prefix: 'qv-demo-',
    session: 'qv-demo-session',
    role: 'qv-demo-role',
    study: 'qv-demo-study',
    quiz: 'qv-demo-quiz',
    account: 'qv-demo-account',
    access: 'qv-demo-access',
    contentReports: 'qv-demo-content-reports',
    cards: 'qv-demo-cards',
    heatmap: 'qv-demo-heatmap',
    google: 'qv-demo-google',
    news: 'qv-demo-news',
    activity: 'qv-demo-activity',
  },
} as const;
