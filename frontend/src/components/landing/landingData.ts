export interface LandingFeatureItem {
  id: string;
  number: string;
  group: "Workspace" | "AI Assistance" | "Fraud Intelligence" | "Investigation" | "Machine Learning";
  title: string;
  description: string;
  href: string;
  featured?: boolean;
  iconName:
    | "LayoutDashboard"
    | "Activity"
    | "PlayCircle"
    | "Sparkles"
    | "Network"
    | "Users"
    | "ShieldAlert"
    | "BrainCircuit"
    | "BriefcaseBusiness"
    | "FileChartColumn"
    | "Database"
    | "FlaskConical"
    | "ChartNoAxesCombined";
}

export const PLATFORM_HIGHLIGHTS = [
  {
    value: "13 Modules",
    label: "Unified Workspace",
    detail: "Monitoring, Gemini AI copilot, graph exploration, XAI & ML research",
  },
  {
    value: "2D & 3D",
    label: "Network Intelligence",
    detail: "Cytoscape.js & Three.js WebGL interactive account topologies",
  },
  {
    value: "3-Layer XAI",
    label: "Evidence Breakdown",
    detail: "Statistical Z-scores, OCSVM sensitivity & causal graph context",
  },
  {
    value: "One-Class SVM",
    label: "Scikit-learn Core",
    detail: "Unsupervised boundary modeling benchmarked vs Isolation Forest & LOF",
  },
] as const;

export const CORE_FEATURES: LandingFeatureItem[] = [
  {
    id: "dashboard",
    number: "01",
    group: "Workspace",
    title: "Intelligence Dashboard",
    description:
      "A centralized overview of financial activity, anomaly indicators, dataset statistics and operational risk metrics.",
    href: "/dashboard",
    iconName: "LayoutDashboard",
  },
  {
    id: "monitor",
    number: "02",
    group: "Workspace",
    title: "Transaction Monitor",
    description:
      "Search, filter and inspect financial transaction records and associated analytical information.",
    href: "/transactions",
    iconName: "Activity",
  },
  {
    id: "replay",
    number: "03",
    group: "Workspace",
    title: "Transaction Replay",
    description:
      "Explore historical transaction activity through a simulated chronological streaming workflow.",
    href: "/transactions/replay",
    iconName: "PlayCircle",
  },
  {
    id: "ai-assistant",
    number: "04",
    group: "AI Assistance",
    title: "AI Financial Intelligence Copilot",
    description:
      "Explore financial data, understand anomaly detection results and summarize investigation evidence through natural language conversations.",
    href: "/ai-assistant",
    featured: true,
    iconName: "Sparkles",
  },
  {
    id: "graph",
    number: "05",
    group: "Fraud Intelligence",
    title: "Graph Intelligence",
    description:
      "Explore financial account relationships through interactive 2D Cytoscape.js and 3D Three.js network visualizations backed by NetworkX analytics.",
    href: "/graph",
    featured: true,
    iconName: "Network",
  },
  {
    id: "accounts",
    number: "06",
    group: "Fraud Intelligence",
    title: "Account Intelligence",
    description:
      "Analyze account behaviour, transaction history, financial relationships and supporting risk indicators.",
    href: "/accounts",
    iconName: "Users",
  },
  {
    id: "alerts",
    number: "07",
    group: "Fraud Intelligence",
    title: "Fraud Alerts",
    description:
      "Review suspicious transaction activity, triage borderline cases and prioritize records requiring investigation.",
    href: "/alerts",
    iconName: "ShieldAlert",
  },
  {
    id: "xai",
    number: "08",
    group: "Fraud Intelligence",
    title: "Explainable AI",
    description:
      "Understand the statistical deviations, local model sensitivities, optional KernelSHAP attributions and network evidence supporting anomaly results.",
    href: "/explainability",
    featured: true,
    iconName: "BrainCircuit",
  },
  {
    id: "cases",
    number: "09",
    group: "Investigation",
    title: "Investigation Cases",
    description:
      "Organize investigation dossiers, supporting evidence, persistent analyst notes and audit history.",
    href: "/investigations",
    iconName: "BriefcaseBusiness",
  },
  {
    id: "reports",
    number: "10",
    group: "Investigation",
    title: "Reports",
    description:
      "Generate, verify with SHA-256 digests and download owner-isolated investigation PDF, Markdown and JSON reports.",
    href: "/reports",
    iconName: "FileChartColumn",
  },
  {
    id: "datasets",
    number: "11",
    group: "Machine Learning",
    title: "Dataset Management",
    description:
      "Inspect dataset characteristics, full-dataset provenance, preprocessing splits and analysis scope.",
    href: "/datasets",
    iconName: "Database",
  },
  {
    id: "ml-lab",
    number: "12",
    group: "Machine Learning",
    title: "ML Laboratory",
    description:
      "Configure and launch bounded experiments across One-Class SVM, Isolation Forest and Local Outlier Factor.",
    href: "/ml-lab",
    iconName: "FlaskConical",
  },
  {
    id: "evaluation",
    number: "13",
    group: "Machine Learning",
    title: "Model Evaluation",
    description:
      "Review scientific evaluation metrics, Precision-Recall curves, confusion matrices and feature-tier ablations.",
    href: "/evaluation",
    iconName: "ChartNoAxesCombined",
  },
];

export const WORKFLOW_STAGES = [
  {
    step: "01",
    title: "Prepare",
    description:
      "Load supported financial transaction datasets, verify integrity and isolate chronological Train, Validation and Held-Out Test partitions.",
  },
  {
    step: "02",
    title: "Analyze",
    description:
      "Extract transaction attributes, historical account velocity features and causal NetworkX graph metrics without future leakage.",
  },
  {
    step: "03",
    title: "Detect",
    description:
      "Apply Scikit-learn One-Class SVM models trained exclusively on normal patterns to flag statistical boundary anomalies.",
  },
  {
    step: "04",
    title: "Explain",
    description:
      "Present Z-score distributional deviations, local perturbation sensitivities and network context for human interpretation.",
  },
  {
    step: "05",
    title: "Investigate",
    description:
      "Explore multi-hop connected accounts, community structures and account timelines inside interactive 2D and 3D graphs.",
  },
  {
    step: "06",
    title: "Report",
    description:
      "Document verified analyst verdicts, supporting attachments and signed SHA-256 PDF reports inside owner-isolated case dossiers.",
  },
] as const;

export const TECH_STACK_LAYERS = [
  {
    layer: "Frontend",
    summary: "Responsive App Router workspace with WCAG 2.2 AA contrast",
    items: ["Next.js", "TypeScript", "Tailwind CSS", "Motion"],
  },
  {
    layer: "Backend",
    summary: "Async REST API with JWT validation and background job orchestration",
    items: ["FastAPI", "Python", "Asyncpg", "Pydantic"],
  },
  {
    layer: "Machine Learning",
    summary: "Unsupervised boundary anomaly detection fitted on normal records",
    items: ["Scikit-learn", "One-Class SVM", "Isolation Forest", "Local Outlier Factor"],
  },
  {
    layer: "Graph Intelligence",
    summary: "Directed financial graph analytics and WebGL/Canvas rendering",
    items: ["NetworkX", "Cytoscape.js", "Three.js", "React Force Graph"],
  },
  {
    layer: "Data Infrastructure",
    summary: "Row Level Security, session management, realtime & private buckets",
    items: [
      "Supabase PostgreSQL",
      "Supabase Authentication",
      "Supabase Realtime",
      "Supabase Storage",
    ],
  },
] as const;

/**
 * Genuine held-out Test partition measurements from Supabase `ml_evaluations`
 * (IBM AML HI-Small, ~1.015M chronological held-out Test records, 0.177% positive prevalence).
 */
export const VERIFIED_RESEARCH_BENCHMARKS = [
  {
    experiment: "One-Class SVM — Baseline",
    tier: "Tier 1 (Tx & FX)",
    fitSamples: "25,000 normal",
    averagePrecision: "0.00391",
    recall: "0.00000",
    fpr: "0.00009",
    runtimeSec: "178.1s",
  },
  {
    experiment: "One-Class SVM — Behaviour",
    tier: "Tier 2 (+ Velocity)",
    fitSamples: "25,000 normal",
    averagePrecision: "0.00242",
    recall: "0.02949",
    fpr: "0.03628",
    runtimeSec: "250.5s",
  },
  {
    experiment: "One-Class SVM — Graph (Active)",
    tier: "Tier 3 (+ NetworkX)",
    fitSamples: "25,000 normal",
    averagePrecision: "0.00360",
    recall: "0.07290",
    fpr: "0.09625",
    runtimeSec: "437.7s",
    active: true,
  },
  {
    experiment: "Isolation Forest Benchmark",
    tier: "Tier 3 (+ NetworkX)",
    fitSamples: "25,000 normal",
    averagePrecision: "0.00526",
    recall: "0.00000",
    fpr: "0.00034",
    runtimeSec: "44.6s",
  },
  {
    experiment: "Local Outlier Factor (novelty=True)",
    tier: "Tier 3 (+ NetworkX)",
    fitSamples: "10,000 normal",
    averagePrecision: "0.00469",
    recall: "0.14469",
    fpr: "0.06625",
    runtimeSec: "43.1s",
  },
] as const;

export const USE_CASES = [
  {
    title: "Suspicious Transaction Review",
    description:
      "Prioritize transactions that deviate from historical amount, timing and channel distributions for structured analyst triage.",
  },
  {
    title: "Financial Network Exploration",
    description:
      "Traverse multi-hop sender and receiver relationships, community clusters and hub accounts in interactive 2D and 3D views.",
  },
  {
    title: "Account Behaviour Analysis",
    description:
      "Inspect historical incoming/outgoing volume, counterparty novelty and temporal frequency shifts at the account level.",
  },
  {
    title: "Evidence-Driven Investigation",
    description:
      "Consolidate flagged alerts, XAI deviation evidence, graph snapshots, investigator notes and SHA-256 PDF reports inside a single case.",
  },
  {
    title: "Machine Learning Research",
    description:
      "Evaluate One-Class SVM feature-tier ablations side by side against Isolation Forest and Local Outlier Factor on imbalanced data.",
  },
] as const;

export const LANDING_FAQS = [
  {
    question: "What is FraudGraph AI?",
    answer:
      "FraudGraph AI is an explainable financial anomaly detection and graph-based investigation platform. It unites Scikit-learn One-Class classification, NetworkX relational graph analytics, three-layer model explainability and persistent Supabase case management.",
  },
  {
    question: "How does FraudGraph AI detect suspicious activity?",
    answer:
      "Models are trained on benign transactions across strict chronological splits using transaction, behavioural velocity and causal graph features. Incoming or replayed transfers are scored by One-Class SVM distance from the learned normal boundary and benchmarked against Isolation Forest and Local Outlier Factor.",
  },
  {
    question: "Does an anomaly score prove that a transaction is fraudulent?",
    answer:
      "No. One-Class anomaly scores measure statistical deviation from normal baseline patterns rather than calibrated fraud probabilities or legal guilt. Every alert requires human analyst review and supporting contextual evidence.",
  },
  {
    question: "What is Graph Intelligence?",
    answer:
      "Graph Intelligence builds directed financial networks using NetworkX on the backend and renders interactive 2D Cytoscape.js and 3D Three.js visualizations so investigators can inspect connected accounts, multi-hop transfer chains and high-risk clusters.",
  },
  {
    question: "What is Explainable AI in FraudGraph AI?",
    answer:
      "Our Explainable AI workbench separates three transparent evidence layers for each flagged prediction: distributional Z-score deviations against training normals, local One-Class SVM boundary sensitivities (plus optional KernelSHAP), and historical account/network context.",
  },
  {
    question: "Does FraudGraph AI connect to live banking systems?",
    answer:
      "No. The platform operates on historical research records (IBM Transactions for AML HI-Small) through PostgreSQL storage and a simulated historical Transaction Replay engine rather than live bank production rails.",
  },
  {
    question: "Can I explore machine learning evaluation results?",
    answer:
      "Yes. Authenticated users can open Dataset Management, ML Laboratory and Model Evaluation to inspect full-dataset vs analyzed subset scopes, Precision-Recall curves, confusion matrices, unseen typology recall and feature-tier comparisons.",
  },
  {
    question: "How do I get started?",
    answer:
      "Click Get Started to create an investigator account with Supabase Authentication, then sign in on the login page to enter your personal Intelligence Dashboard and explore all thirteen analytical modules including the Gemini AI Assistant.",
  },
] as const;
