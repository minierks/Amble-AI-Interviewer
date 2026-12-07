/**
 * Profession catalog — the single source of truth for interview tracks.
 *
 * Every candidate report keeps the same five JSON sections
 * (technicalEvaluation, problemSolving, communication, behavioralPerformance, jobFit)
 * so existing pages and PDFs keep working. Each profession decides what those
 * sections MEAN: their display label, what the AI should look for, and how much
 * each one weighs in the overall score.
 *
 * Served to the client by GET /api/professions.
 */

const SECTION_KEYS = [
  "technicalEvaluation",
  "problemSolving",
  "communication",
  "behavioralPerformance",
  "jobFit",
];

const LEVELS = {
  entry: {
    id: "entry",
    label: "Entry level / Fresher",
    calibration:
      "Student, intern or fresher (0–1 years). Expect solid fundamentals, clear reasoning and willingness to learn — not deep production experience. Do not penalise lack of industry experience; reward correct basics, structured thinking and honest answers.",
  },
  mid: {
    id: "mid",
    label: "Mid level (1–4 years)",
    calibration:
      "Professional with 1–4 years of experience. Expect fundamentals plus practical, hands-on examples from real work, sensible trade-offs and independent ownership of tasks.",
  },
  senior: {
    id: "senior",
    label: "Senior (5+ years)",
    calibration:
      "Experienced professional (5+ years). Expect depth, strong trade-off reasoning, examples of leading work or people, and awareness of business impact. Hold answers to a high bar.",
  },
};

const COMMON_COMMUNICATION = {
  label: "Communication",
  lookFor: [
    "Clear, structured answers (point → reason → example)",
    "Explains ideas simply and concisely without rambling",
    "Listens to the question and answers what was asked",
  ],
};

const PROFESSIONS = [
  // ── Tech ──────────────────────────────────────────────────────────────
  {
    id: "sde",
    group: "Tech",
    label: "Software Development Engineer (SDE)",
    shortLabel: "SDE",
    description: "Data structures & algorithms, CS fundamentals and coding problem solving.",
    focusAreas: [
      "Data structures & algorithms",
      "Time / space complexity",
      "OOP & design principles",
      "Operating systems, DBMS, networking basics",
      "System design basics",
    ],
    sections: {
      technicalEvaluation: {
        label: "CS Fundamentals",
        lookFor: [
          "Correct knowledge of data structures, OOP, OS, DBMS and networking",
          "Accurate use of technical terms",
          "Depth beyond textbook definitions",
        ],
      },
      problemSolving: {
        label: "Problem Solving & DSA",
        lookFor: [
          "Breaks problems down and states an approach before coding",
          "Reasons about time/space complexity and edge cases",
          "Improves a brute-force solution towards an optimal one",
        ],
      },
      communication: COMMON_COMMUNICATION,
      behavioralPerformance: {
        label: "Collaboration & Ownership",
        lookFor: ["Explains own role in projects", "Owns mistakes and learnings", "Works well in a team"],
      },
      jobFit: {
        label: "Role Fit",
        lookFor: ["Skills match the job description", "Projects relevant to the role"],
      },
    },
    weights: { technicalEvaluation: 0.25, problemSolving: 0.35, communication: 0.15, behavioralPerformance: 0.1, jobFit: 0.15 },
  },
  {
    id: "development",
    group: "Tech",
    label: "Web / App Development",
    shortLabel: "Development",
    description: "Frontend, backend and full-stack development: frameworks, APIs, databases and debugging.",
    focusAreas: [
      "Frontend (HTML, CSS, JavaScript, React or similar)",
      "Backend & REST APIs",
      "Databases (SQL / NoSQL)",
      "Debugging, testing & Git",
      "Deployment & performance basics",
    ],
    sections: {
      technicalEvaluation: {
        label: "Development Skills",
        lookFor: [
          "Practical knowledge of frameworks, APIs and databases",
          "Understands how frontend, backend and data layers connect",
          "Mentions testing, version control and security basics",
        ],
      },
      problemSolving: {
        label: "Debugging & Design",
        lookFor: [
          "Systematic approach to debugging a broken feature",
          "Sensible design of a small feature, API or schema",
          "Considers trade-offs (performance, maintainability)",
        ],
      },
      communication: COMMON_COMMUNICATION,
      behavioralPerformance: {
        label: "Project Ownership",
        lookFor: ["Describes real projects and own contribution", "Learns new tools independently", "Team collaboration"],
      },
      jobFit: {
        label: "Role Fit",
        lookFor: ["Tech stack matches the job description", "Relevant project experience"],
      },
    },
    weights: { technicalEvaluation: 0.35, problemSolving: 0.25, communication: 0.15, behavioralPerformance: 0.1, jobFit: 0.15 },
  },
  {
    id: "data_analytics",
    group: "Tech",
    label: "Data Analytics",
    shortLabel: "Data Analytics",
    description: "SQL, Excel, statistics, dashboards and turning data into business insight.",
    focusAreas: [
      "SQL (joins, aggregations, window functions)",
      "Excel / spreadsheets",
      "Statistics & probability basics",
      "Data visualisation & dashboards (Power BI / Tableau)",
      "Business metrics & storytelling with data",
    ],
    sections: {
      technicalEvaluation: {
        label: "SQL, Tools & Statistics",
        lookFor: [
          "Correct SQL and spreadsheet concepts",
          "Understands basic statistics (mean/median, distributions, correlation vs causation)",
          "Familiarity with BI / visualisation tools",
        ],
      },
      problemSolving: {
        label: "Analytical Thinking",
        lookFor: [
          "Turns a vague business question into measurable metrics",
          "Checks data quality and assumptions",
          "Draws sensible, evidence-backed conclusions",
        ],
      },
      communication: {
        label: "Data Storytelling",
        lookFor: ["Explains findings to non-technical people", "Structured, concise answers", "Uses examples and numbers"],
      },
      behavioralPerformance: {
        label: "Business Sense & Ownership",
        lookFor: ["Connects analysis to business impact", "Owns projects end to end", "Curiosity"],
      },
      jobFit: {
        label: "Role Fit",
        lookFor: ["Tools and domain match the job description"],
      },
    },
    weights: { technicalEvaluation: 0.3, problemSolving: 0.3, communication: 0.15, behavioralPerformance: 0.1, jobFit: 0.15 },
  },
  {
    id: "ai_engineer",
    group: "Tech",
    label: "AI / ML Engineer",
    shortLabel: "AI Engineer",
    description: "Machine learning fundamentals, deep learning, LLMs, evaluation and deployment.",
    focusAreas: [
      "ML fundamentals (bias/variance, overfitting, metrics)",
      "Deep learning & neural networks",
      "LLMs, prompting, RAG & fine-tuning",
      "Model evaluation & experiment design",
      "Python, data pipelines & MLOps basics",
    ],
    sections: {
      technicalEvaluation: {
        label: "ML / AI Knowledge",
        lookFor: [
          "Correct understanding of core ML and deep learning concepts",
          "Knows when to use which model or technique",
          "Awareness of modern LLM techniques (RAG, fine-tuning, embeddings)",
        ],
      },
      problemSolving: {
        label: "Applied Problem Solving",
        lookFor: [
          "Frames a real problem as an ML task with the right metric",
          "Handles data issues (imbalance, leakage, quality)",
          "Thinks about evaluation, cost and deployment",
        ],
      },
      communication: COMMON_COMMUNICATION,
      behavioralPerformance: {
        label: "Project Ownership",
        lookFor: ["Explains own ML projects and results honestly", "Learns from failed experiments", "Responsible AI awareness"],
      },
      jobFit: {
        label: "Role Fit",
        lookFor: ["Skills and projects match the job description"],
      },
    },
    weights: { technicalEvaluation: 0.35, problemSolving: 0.3, communication: 0.1, behavioralPerformance: 0.1, jobFit: 0.15 },
  },

  // ── Business ──────────────────────────────────────────────────────────
  {
    id: "finance",
    group: "Business",
    label: "Finance",
    shortLabel: "Finance",
    description: "Accounting, financial statements, valuation, markets and financial modelling.",
    focusAreas: [
      "Accounting & the three financial statements",
      "Valuation (DCF, multiples)",
      "Corporate finance (NPV, IRR, cost of capital)",
      "Markets & current economic events",
      "Excel & financial modelling",
    ],
    sections: {
      technicalEvaluation: {
        label: "Financial Knowledge",
        lookFor: [
          "Correct accounting and financial statement concepts",
          "Understands valuation methods and when to use them",
          "Accurate use of finance terminology",
        ],
      },
      problemSolving: {
        label: "Quantitative & Analytical Reasoning",
        lookFor: [
          "Works through numbers and estimates correctly",
          "Walks through how a change flows across the statements",
          "Makes reasoned investment or business judgements",
        ],
      },
      communication: COMMON_COMMUNICATION,
      behavioralPerformance: {
        label: "Professionalism & Integrity",
        lookFor: ["Attention to detail", "Ethical judgement", "Handles pressure calmly"],
      },
      jobFit: {
        label: "Role Fit",
        lookFor: ["Knowledge matches the finance role (IB, corporate finance, accounting, etc.)", "Market awareness"],
      },
    },
    weights: { technicalEvaluation: 0.35, problemSolving: 0.25, communication: 0.15, behavioralPerformance: 0.1, jobFit: 0.15 },
  },
  {
    id: "product_management",
    group: "Business",
    label: "Product Management",
    shortLabel: "Product Management",
    description: "Product sense, metrics, prioritisation, user empathy and execution.",
    focusAreas: [
      "Product sense & user empathy",
      "Metrics & success measurement",
      "Prioritisation frameworks (RICE, MoSCoW)",
      "Product design / improvement cases",
      "Stakeholder management & execution",
    ],
    sections: {
      technicalEvaluation: {
        label: "Product Sense",
        lookFor: [
          "Starts from the user and their problem",
          "Generates thoughtful, creative product ideas",
          "Understands the business model",
        ],
      },
      problemSolving: {
        label: "Metrics & Prioritisation",
        lookFor: [
          "Defines clear success metrics",
          "Prioritises with a framework and explicit trade-offs",
          "Diagnoses a metric drop in a structured way",
        ],
      },
      communication: COMMON_COMMUNICATION,
      behavioralPerformance: {
        label: "Leadership & Stakeholders",
        lookFor: ["Influences without authority", "Handles conflict between teams", "Owns outcomes"],
      },
      jobFit: {
        label: "Role Fit",
        lookFor: ["Domain and experience match the product role"],
      },
    },
    weights: { technicalEvaluation: 0.3, problemSolving: 0.25, communication: 0.2, behavioralPerformance: 0.15, jobFit: 0.1 },
  },
  {
    id: "hr",
    group: "Business",
    label: "Human Resources (HR)",
    shortLabel: "HR",
    description: "Recruitment, employee relations, HR policies, labour law basics and people skills.",
    focusAreas: [
      "Talent acquisition & recruitment process",
      "Employee engagement & retention",
      "HR policies, compliance & labour law basics",
      "Conflict resolution & grievance handling",
      "Performance management",
    ],
    sections: {
      technicalEvaluation: {
        label: "HR Knowledge & Practices",
        lookFor: [
          "Understands the recruitment lifecycle and HR processes",
          "Awareness of compliance and labour law basics",
          "Knows common HR metrics (attrition, time-to-hire)",
        ],
      },
      problemSolving: {
        label: "Situational Judgement",
        lookFor: [
          "Handles employee conflict or grievance scenarios fairly",
          "Balances employee and company interests",
          "Proposes practical, policy-aware solutions",
        ],
      },
      communication: {
        label: "Communication & Empathy",
        lookFor: ["Empathetic and respectful tone", "Clear, structured answers", "Active listening"],
      },
      behavioralPerformance: {
        label: "Interpersonal Skills & Ethics",
        lookFor: ["Builds trust", "Maintains confidentiality", "Ethical judgement"],
      },
      jobFit: {
        label: "Role Fit",
        lookFor: ["Experience matches the HR role (recruiting, HRBP, L&D, etc.)"],
      },
    },
    weights: { technicalEvaluation: 0.25, problemSolving: 0.25, communication: 0.2, behavioralPerformance: 0.2, jobFit: 0.1 },
  },

  // ── General ───────────────────────────────────────────────────────────
  {
    id: "general",
    group: "General",
    label: "General (any role)",
    shortLabel: "General",
    description: "Common interview round for any field: introduction, strengths, teamwork, situations and goals.",
    focusAreas: [
      "Self-introduction & background",
      "Strengths, weaknesses & motivation",
      "Teamwork & conflict situations",
      "Situational / behavioural (STAR) questions",
      "Career goals & role understanding",
    ],
    sections: {
      technicalEvaluation: {
        label: "Role Knowledge",
        lookFor: [
          "Understands what the role and company involve",
          "Relevant knowledge from studies or experience",
        ],
      },
      problemSolving: {
        label: "Problem Solving & Judgement",
        lookFor: ["Thinks through situational questions logically", "Makes reasonable decisions under constraints"],
      },
      communication: COMMON_COMMUNICATION,
      behavioralPerformance: {
        label: "Behavioural & Attitude",
        lookFor: [
          "Uses concrete examples (STAR: situation, task, action, result)",
          "Self-awareness, ownership and positive attitude",
          "Teamwork",
        ],
      },
      jobFit: {
        label: "Motivation & Fit",
        lookFor: ["Clear career goals", "Genuine interest in the role"],
      },
    },
    weights: { technicalEvaluation: 0.15, problemSolving: 0.2, communication: 0.25, behavioralPerformance: 0.25, jobFit: 0.15 },
  },
];

const DEFAULT_PROFESSION = "general";
const DEFAULT_LEVEL = "entry";

const getProfession = (id) => PROFESSIONS.find((p) => p.id === id) || PROFESSIONS.find((p) => p.id === DEFAULT_PROFESSION);
const getLevel = (id) => LEVELS[id] || LEVELS[DEFAULT_LEVEL];
const isValidProfession = (id) => PROFESSIONS.some((p) => p.id === id);
const isValidLevel = (id) => Boolean(LEVELS[id]);

/** Display labels for the five report sections of a profession. */
const getSectionLabels = (professionId) => {
  const profession = getProfession(professionId);
  return Object.fromEntries(SECTION_KEYS.map((key) => [key, profession.sections[key].label]));
};

/** Overall score = weighted average of the five section scores (rounded, 0–100). */
const computeWeightedScore = (professionId, report) => {
  const { weights } = getProfession(professionId);
  let total = 0;
  for (const key of SECTION_KEYS) {
    total += (Number(report?.[key]?.score) || 0) * weights[key];
  }
  return Math.round(Math.max(0, Math.min(100, total)));
};

/** Public catalog for the client (no internal-only fields needed beyond what the UI shows). */
const getCatalog = () => ({
  professions: PROFESSIONS.map((p) => ({
    id: p.id,
    group: p.group,
    label: p.label,
    shortLabel: p.shortLabel,
    description: p.description,
    focusAreas: p.focusAreas,
    sectionLabels: getSectionLabels(p.id),
  })),
  levels: Object.values(LEVELS).map(({ id, label }) => ({ id, label })),
  defaults: { profession: DEFAULT_PROFESSION, level: DEFAULT_LEVEL },
});

module.exports = {
  SECTION_KEYS,
  PROFESSIONS,
  LEVELS,
  DEFAULT_PROFESSION,
  DEFAULT_LEVEL,
  getProfession,
  getLevel,
  isValidProfession,
  isValidLevel,
  getSectionLabels,
  computeWeightedScore,
  getCatalog,
};
