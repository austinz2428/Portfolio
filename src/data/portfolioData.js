export const portfolioData = {
  personal: {
    name: "Austin Zilincik",
    statement1: "Software should be durable, efficient, and built with intention. Quality is about what you refine, not how much you add.",
    statement2: "I build software engineered with precision, discipline, and purpose.",
    email: "austinzilincik@oakland.edu",
    githubUsername: "austinz2428",
    githubUrl: "https://github.com/austinz2428",
  },

  // Curated fallback list matching currently pinned GitHub repositories
  projects: [
    {
      id: "shipfinder",
      name: "ShipFinder",
      url: "https://github.com/austinz2428/ShipFinder",
      liveUrl: "https://austinz2428.github.io/ShipFinder/",
      description: "Real-time maritime vessel tracking and 3D fairway simulation platform combining live global AIS positions, telemetry dossiers, and WebGL visualizations.",
      tech: "JavaScript · WebGL · Real-Time AIS",
    },
    {
      id: "headsup",
      name: "headsup",
      url: "https://github.com/austinz2428/headsup",
      description: "Django event and reminder platform with Google Calendar and ICS feed synchronization, shared events, and automated notifications.",
      tech: "Python · Django · Google Calendar API",
    },
    {
      id: "photolocator",
      name: "PhotoLocator",
      url: "https://github.com/austinz2428/PhotoLocator",
      description: "Visual geolocation pipeline combining deep feature matching with SuperPoint and LightGlue.",
      tech: "Python · Computer Vision",
    },
    {
      id: "lr-compiler",
      name: "LR-Compiler",
      url: "https://github.com/austinz2428/LR-Compiler",
      description: "An LR parser and compiler implementation in C++ handling grammar evaluation, syntax analysis, and tokenization.",
      tech: "C++ · Compilers",
    },
    {
      id: "portfolio",
      name: "Portfolio",
      url: "https://github.com/austinz2428/Portfolio",
      description: "The minimalist portfolio you're viewing right now.",
      tech: "React · Vite · Tailwind CSS",
    },
  ],

  // Curated metadata applied automatically whenever these repos are pinned on GitHub
  curatedOverrides: [
    {
      id: "tesla-usb",
      name: "Tesla-USB",
      url: "https://github.com/austinz2428/Tesla-USB",
      description: "Python automation scripts and storage drive management utilities for automotive systems.",
      tech: "Python · Automation",
    },
    {
      id: "stock-predictor",
      name: "Stock-Predictor",
      url: "https://github.com/austinz2428/Stock-Predictor",
      description: "Machine learning model analyzing financial time-series data to forecast market trends.",
      tech: "Python · Machine Learning",
    },
  ],
};
