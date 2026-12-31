export const portfolioData = {
  personal: {
    name: "Austin Zilincik",
    statement1: "Software should be durable, efficient, and built with intention. Quality is about what you refine, not how much you add.",
    statement2: "I build software engineered with precision, discipline, and purpose.",
    email: "austinzilincik@oakland.edu",
    githubUsername: "austinz2428",
    githubUrl: "https://github.com/austinz2428",
  },

  // Public repositories to leave off the site, by exact name
  hiddenRepos: [],

  // Optional extras, by exact repository name. The README always wins over
  // `description`, which is only used when a repository has no usable README.
  projectNotes: {
    Stormline: {
      liveUrl: "https://stormline-radar.pages.dev/",
    },
    "Pool-Hall": {
      liveUrl: "https://pool-hall.pages.dev/",
    },
    ShipFinder: {
      liveUrl: "https://shipfinder.pages.dev/",
      tech: "JavaScript · WebGL · Real-Time AIS",
    },
    headsup: {
      tech: "Python · Django · Google Calendar API",
    },
    PhotoLocator: {
      tech: "Python · Computer Vision",
    },
    "LR-Compiler": {
      description: "An LR parser and compiler implementation in C++ handling grammar evaluation, syntax analysis, and tokenization.",
      tech: "C++ · Compilers",
    },
    Portfolio: {
      tech: "React · Vite · Tailwind CSS",
    },
    "Tesla-USB": {
      tech: "Python · Automation",
    },
    "Stock-Predictor": {
      description: "Machine learning model analyzing financial time-series data to forecast market trends.",
      tech: "Python · Machine Learning",
    },
  },
};
