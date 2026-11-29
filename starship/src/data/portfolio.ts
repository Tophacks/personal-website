/**
 * Single source of truth for every piece of portfolio content shown in the
 * 3D experience, the classic HTML fallback and the JSON-LD metadata.
 *
 * Every statement is transcribed from the existing, live portfolio
 * (index.html, resumes.html, projects/*.html, README.md) — nothing is invented.
 * Where the existing site states a limitation or a negative result it is kept.
 *
 * Link rules (enforced by tests/data.test.ts):
 *  - private repositories (Kinora/MingleWorld, Quadmates, MergerLab,
 *    CognitiveEngine, staff-management-app) are never linked;
 *  - `site()` links resolve against the deployed portfolio root.
 */

export const PROD_ORIGIN = 'https://personal-website-ten-lyart.vercel.app/';

/** Resolve a path in the existing portfolio relative to the deployed /ship/ page. */
export function site(path: string): string {
  const isDev = typeof import.meta !== 'undefined' && (import.meta as any).env?.DEV;
  return (isDev ? PROD_ORIGIN : '../') + path;
}

export type Status = 'live' | 'prototype' | 'research' | 'private' | 'in-development';

export interface Link { label: string; href: string; kind: 'demo' | 'github' | 'case-study' | 'article' | 'resume' | 'live' | 'contact' }
export interface Shot { src: string; alt: string; caption: string; kind: 'screenshot' | 'diagram' | 'concept' }
export interface ResultRow { label: string; value: string }

export interface Project {
  id: string;
  name: string;
  tagline: string;
  category: string;
  status: Status;
  statusText: string;
  evidence: string;
  overview: string[];
  architecture: { steps: { name: string; detail: string }[]; notes: string[] };
  challenges: string[];
  results: { title: string; rows: ResultRow[]; notes: string[] };
  limitations: string[];
  stack: string[];
  links: Link[];
  shots: Shot[];
  sourceNote: string;
}

const media = (f: string) => site('assets/project-media/' + f);

export const projects: Project[] = [
  {
    id: 'kinora', name: 'Kinora', category: 'Founder project · Social platform',
    tagline: 'Life is meant to be experienced, not compared.',
    status: 'private', statusText: 'Private prototype · In development. No public launch.',
    evidence: 'Case study and homepage as published',
    overview: [
      'A casual social place you can pick up in a minute. Make your Kin, an original, customisable avatar, meet someone, and do something together: a game, a hangout or just a chat. Friends, a date or just something to do.',
      'Kinora reimagines digital social interaction around shared experiences rather than passive scrolling, without swipes, popularity scores or endless feeds.',
    ],
    architecture: {
      steps: [
        { name: 'Perceive', detail: 'Interpret conversational signals and uncertainty' },
        { name: 'Decide', detail: 'Character state, values and behavioural choices' },
        { name: 'Express', detail: 'Language, voice and animation' },
      ],
      notes: ['Conceptual architecture, not a performance benchmark.', 'Built with Next.js, TypeScript, Supabase and React Three Fiber.'],
    },
    challenges: [
      '18+ only, with no attractiveness or popularity scoring.',
      'AI practice characters are always labelled as AI, never companions.',
      'Safety built in: block and report tools, with report limits enforced in the database.',
      'Private by default: every table is protected by row-level security.',
    ],
    results: {
      title: 'Verified results',
      rows: [{ label: 'Working today', value: 'Accounts, 18+ confirmation, the Kin builder and profiles' }, { label: 'Building next', value: 'Shared places, mini-games, AI practice and meeting other people' }],
      notes: ['No public launch, adoption figures or validated performance claims are presented.'],
    },
    limitations: ['Nothing is publicly launched.', 'The trailer is "coming soon". The illustration on the case-study page is concept art, not a gameplay screenshot.'],
    stack: ['Next.js', 'TypeScript', 'Supabase', 'React Three Fiber'],
    links: [{ label: 'Kinora case study', href: site('projects/kinora.html'), kind: 'case-study' }],
    shots: [{ src: media('kinora.jpg'), alt: 'Capture of the running Kinora prototype', caption: 'Captured from the running prototype (local build).', kind: 'screenshot' }],
    sourceNote: 'Private repository — not linked. Case study is public.',
  },
  {
    id: 'cognitive-engine', name: 'CognitiveEngine', category: 'Research & development · Character cognition',
    tagline: 'The cognition layer behind Kinora’s characters.',
    status: 'in-development', statusText: 'In development · private · part of Kinora',
    evidence: 'Only information published in the Kinora case study',
    overview: [
      'An independently developed cognitive engine combines mathematical affect modelling, probabilistic appraisal, personality, values and behavioural selection with language and voice generation.',
      'This module intentionally shows only what has already been approved for public display on the Kinora case study.',
    ],
    architecture: {
      steps: [
        { name: 'Perceive', detail: 'Interpret conversational signals and uncertainty' },
        { name: 'Decide', detail: 'Character state, values and behavioural choices' },
        { name: 'Express', detail: 'Language, voice and animation' },
      ],
      notes: ['Conceptual architecture, not a performance benchmark.', 'The experimental Python and neural-computation direction is under development.'],
    },
    challenges: ['Improve conversational realism, independent character behaviour and voice integration, followed by private user evaluation.'],
    results: { title: 'Verified results', rows: [], notes: ['No benchmarks, accuracy figures or user-study results are published, so none are shown.'] },
    limitations: ['Specialized neural perception and real-time acoustic interpretation are planned, not validated product capabilities.', 'No source code, repository or demonstration is public.'],
    stack: ['Python (experimental)', 'Neural computation (experimental)'],
    links: [{ label: 'Kinora case study', href: site('projects/kinora.html'), kind: 'case-study' }],
    shots: [],
    sourceNote: 'Private repository — not linked. Content limited to the public Kinora case study.',
  },
  {
    id: 'quadmates', name: 'Quadmates', category: 'Full-stack product · Founder project',
    tagline: 'From a list of students to an accepted study request and a conversation.',
    status: 'live', statusText: 'Live app · founder project',
    evidence: 'Reviewed 23 October 2026 (private snapshot 36f1da7)',
    overview: [
      'Find a study partner and make a plan to meet. Matches come with reasons: shared courses, overlapping hours and study styles, not a bare score.',
      'Quadmates brings discovery, requests, messaging, groups and session coordination into one product.',
    ],
    architecture: {
      steps: [
        { name: 'Discover', detail: 'Courses · availability · style' },
        { name: 'Connect', detail: 'Request → acceptance' },
        { name: 'Coordinate', detail: 'Messages · study sessions' },
      ],
      notes: [
        'React client handles discovery and conversation state; Express routes check membership and persist messages; Supabase provides authentication, Postgres, storage and broadcast events.',
        'The message route stores a message before broadcasting it. The chat UI merges responses and broadcast events by message ID to avoid duplicates. Typing notifications are throttled to roughly one update per 1.8 seconds.',
      ],
    },
    challenges: [
      'Make recommendations explainable: the compatibility function returns a score alongside shared courses, overlapping minutes and shared study styles.',
      'Keep the write path separate from delivery; failed sends retain the draft and expose a retry action.',
    ],
    results: {
      title: 'Verified results',
      rows: [
        { label: 'Course overlap', value: 'up to 50 points (saturates at 3 shared courses)' },
        { label: 'Availability', value: 'up to 35 points (saturates at 10 shared hours)' },
        { label: 'Study style', value: 'up to 15 points (saturates at 2 shared styles)' },
        { label: 'Worked example', value: '2 courses + 5 h + 1 style → round(33.33 + 17.5 + 7.5) = 58/100 (illustration, not a user result)' },
      ],
      notes: ['No adoption, retention, latency or security-audit result is claimed in the case study.'],
    },
    limitations: [
      'Fixed ranking weights are not calibrated against completed study sessions.',
      'Pairwise availability overlap can double-count overlapping entries.',
      'Message persistence and broadcast delivery are separate operations, so reconnect recovery needs end-to-end verification.',
      'Route-level checks alone do not establish the security of realtime subscriptions.',
    ],
    stack: ['React 18', 'Vite', 'Express', 'Supabase', 'Postgres'],
    links: [
      { label: 'Open Quadmates', href: 'https://quadmates.ca', kind: 'live' },
      { label: 'Case study', href: site('projects/quadmates.html'), kind: 'case-study' },
    ],
    shots: [
      { src: media('quadmates.jpg'), alt: 'Public Quadmates entry page', caption: 'Public entry page; no authenticated profiles or conversations.', kind: 'screenshot' },
      { src: media('quadmates-diagram.svg'), alt: 'Quadmates product workflow diagram', caption: 'Product workflow derived from the reviewed routes and compatibility function. Architecture illustration, not an app screenshot.', kind: 'diagram' },
    ],
    sourceNote: 'Private repository — not linked.',
  },
  {
    id: 'transitops', name: 'TransitOps', category: 'Simulation · Comparative evaluation',
    tagline: 'A testbed that makes dispatch decisions visible, and their consequences measurable.',
    status: 'prototype', statusText: 'Simulation prototype · live demo',
    evidence: 'Reproduced locally 23 October 2026 (snapshot 9ca404a)',
    overview: [
      'A transit-operations simulator for testing how dispatch decisions affect passengers across a four-stop synthetic corridor.',
      'A locally sensible rule, such as sending an extra bus toward anticipated demand, can still worsen service elsewhere.',
    ],
    architecture: {
      steps: [
        { name: 'Scenario', detail: 'Seed 17 · 60 simulated minutes · synthetic demand' },
        { name: 'Controller', detail: 'Baseline vs adaptive dispatch + signal priority' },
        { name: 'Evaluate', detail: 'Metrics, event logs and timeline traced to decisions' },
      ],
      notes: [
        'FastAPI exposes the API; Next.js presents the interface. A Python corridor model advances queues, vehicles and dispatch in minute steps.',
        'A separate SUMO / TraCI path steps microscopic traffic and applies signal-priority actions (70 m approach threshold, 15-second cooldown per signal). The two are distinct models, not interchangeable evidence.',
      ],
    },
    challenges: [
      'Compare policies under identical scenarios so a result traces back to operating decisions.',
      'Read average wait alongside the queue remaining at the end, so a policy cannot look good because hard-to-serve passengers never boarded.',
    ],
    results: {
      title: 'Measured results (corridor engine, seed 17, 60 min)',
      rows: [
        { label: 'Average wait (boarded)', value: 'Baseline 9.92 min · Adaptive 11.63 min' },
        { label: 'Passengers boarded', value: 'Baseline 476 · Adaptive 451' },
        { label: 'Left waiting', value: 'Baseline 21 · Adaptive 46' },
        { label: 'Maximum queue', value: 'Baseline 71 · Adaptive 117' },
        { label: 'Signal-priority requests', value: 'Baseline 0 · Adaptive 5' },
      ],
      notes: ['Negative result kept: the adaptive case increased average wait by 1.70 minutes and left 25 more passengers waiting. More interventions did not produce better service in this scenario.'],
    },
    limitations: [
      'Synthetic demand and simplified travel times; not calibrated to an operating transit agency.',
      'One scenario does not establish performance across a network.',
      'The result table comes from the corridor engine, not the SUMO path.',
    ],
    stack: ['Python', 'FastAPI', 'Next.js', 'SUMO / TraCI'],
    links: [
      { label: 'Open the app', href: 'https://transitops-phi.vercel.app/', kind: 'live' },
      { label: 'Source on GitHub', href: 'https://github.com/Tophacks/TransitOps', kind: 'github' },
      { label: 'Case study', href: site('projects/transitops.html'), kind: 'case-study' },
    ],
    shots: [
      { src: media('transitops.jpg'), alt: 'Public TransitOps simulator interface', caption: 'Public TransitOps simulator UI; not an operating transit-agency feed.', kind: 'screenshot' },
      { src: media('transitops-diagram.svg'), alt: 'TransitOps architecture diagram', caption: 'Source-derived architecture illustration.', kind: 'diagram' },
    ],
    sourceNote: 'Public repository.',
  },
  {
    id: 'mergerlab', name: 'MergerLab', category: 'Research · Evaluation',
    tagline: 'Could AI-assisted analysis have flagged Adobe’s proposed $20B Figma deal as unusually risky?',
    status: 'research', statusText: 'Research prototype · private repository',
    evidence: 'Reviewed 28 November 2026',
    overview: [
      'A deal screen is only useful if it can be separated from hindsight. MergerLab asks what could have been known on the announcement date (15 September 2022), and records when the evidence is too thin to support a decision.',
    ],
    architecture: {
      steps: [
        { name: 'Evidence', detail: 'SEC filing index → screened transaction roster' },
        { name: 'Evaluate', detail: 'Chronological Python evaluation with dated payment evidence and a public resolution ledger' },
        { name: 'Present', detail: 'Forecast CSV and research JSON → React + TypeScript case study' },
      ],
      notes: [
        'Both models, a historical base rate and an L2 logistic regression, abstain until the training set holds five observations per class. A flag requires ten earlier out-of-sample forecasts with public outcomes.',
        'For each forecast date, both the deal announcement and the first public evidence of its resolution must strictly precede that date.',
      ],
    },
    challenges: ['Separate the screen from hindsight: use only what was knowable on announcement day.', 'Treat abstention as a legitimate, recorded result.'],
    results: {
      title: 'Cycle 2 results as reported in the project README',
      rows: [
        { label: 'Decision', value: 'Indeterminate — insufficient eligible historical data' },
        { label: 'Announcement-day cohort', value: '5 completed transactions · 0 abandonments · 0 eligible historical forecasts' },
        { label: 'Verified payment evidence', value: '5 of 5 comparison deals, plus the flagship' },
        { label: 'Paired probability forecasts', value: '0 of 5 comparison deals' },
        { label: 'Threshold decisions', value: '0 of 5 comparison deals' },
        { label: 'Incremental predictive performance from AI', value: 'Unestimable' },
        { label: 'Separate extraction demonstration', value: 'SmolLM2 matched 5/6, identical to always predicting cash' },
      ],
      notes: ['The model issued neither a probability nor a flag. Abstaining is a result.'],
    },
    limitations: [
      'A single quarter of tender offers misses private targets and negotiated mergers structured without tender offers.',
      'Every comparison offer used cash, so the frame lacks variation for Adobe’s mixed consideration.',
      'Modern language models may recognise the flagship.',
      'The isolated extractor saw only curated fragments, an easier task than reading full filings.',
    ],
    stack: ['Python', 'scikit-learn', 'React', 'TypeScript'],
    links: [{ label: 'Case study', href: site('projects/mergerlab.html'), kind: 'case-study' }],
    shots: [{ src: media('mergerlab.webp'), alt: 'MergerLab case study screen showing the Adobe–Figma historical cutoff and the model’s decision', caption: 'Capture of the case-study interface, running locally from a committed research snapshot. Public SEC-sourced evidence only.', kind: 'screenshot' }],
    sourceNote: 'Private repository — not linked. The case study reproduces results and one interface capture only.',
  },
  {
    id: 'neurosim', name: 'NeuroSim 2.0', category: 'Reinforcement learning · Experimental',
    tagline: 'A custom two-dimensional landing environment with training and evaluation tools.',
    status: 'research', statusText: 'Research experiment · manual mission control only',
    evidence: 'Reviewed 23 October 2026 (snapshot f32c0f6)',
    overview: [
      'A landing-environment experiment connecting state, control actions, reward design and outcome-based evaluation. A landing controller must manage position, speed, attitude and fuel together.',
      'Gymnasium defines the environment interface; Stable-Baselines3 supplies PPO. This project does not implement PPO from scratch.',
    ],
    architecture: {
      steps: [
        { name: 'Observe', detail: 'Position · velocity · attitude · fuel' },
        { name: 'Act', detail: 'Policy → declared controls (throttle, gimbal, RCS)' },
        { name: 'Evaluate', detail: 'Success · crash · timeout' },
      ],
      notes: [
        'Eight normalized observations and three declared actions. Reward is not the success criterion: touchdown success separately requires bounded position error, speeds, tilt and angular rate.',
        'The evaluator defaults to 100 deterministic-policy episodes starting at seed 10000 and writes per-episode CSV plus summary JSON.',
      ],
    },
    challenges: ['A training reward summarizes objectives but can conceal undesirable behaviour, so evaluation records outcomes rather than relying on reward.'],
    results: {
      title: 'Current result · implementation incomplete',
      rows: [
        { label: 'Environment', value: 'Does not parse in the reviewed snapshot: literal backslash-n in the info dictionary (line 114)' },
        { label: 'RCS', value: 'Penalized and recorded, but does not enter the dynamics' },
        { label: 'Trained policy', value: 'No checkpoint or evaluation output committed' },
      ],
      notes: ['A landing-success percentage cannot be substantiated from this repository, so none is claimed.'],
    },
    limitations: [
      'The browser mission control is a manual port of the intended equations, not a trained AI policy or validated flight controller.',
      'Seeded randomness in the browser is deterministic but not byte-for-byte NumPy seed parity.',
      'Physics are intentionally simplified; this is software experimentation, not validated flight control.',
    ],
    stack: ['Python', 'Gymnasium', 'Stable-Baselines3 PPO', 'JavaScript port'],
    links: [
      { label: 'Mission control (manual)', href: site('neurosim-mission.html'), kind: 'demo' },
      { label: 'Source on GitHub', href: 'https://github.com/Tophacks/NeuroSim-2.0', kind: 'github' },
      { label: 'Case study', href: site('projects/neurosim.html'), kind: 'case-study' },
    ],
    shots: [{ src: media('neurosim-diagram.svg'), alt: 'NeuroSim observe, act, evaluate diagram', caption: 'Source-grounded simulation architecture. No trained-policy success is implied.', kind: 'diagram' }],
    sourceNote: 'Public repository.',
  },
  {
    id: 'staffflow', name: 'Staffflow', category: 'Product engineering · Internal people operations',
    tagline: 'From a founder’s staffing spreadsheet to a coordinated team workspace.',
    status: 'prototype', statusText: 'Internal product · active prototype',
    evidence: 'Reviewed 23 October 2026',
    overview: [
      'A team workspace built for Quadmates: hiring, assessments, onboarding and time tracking, in a role-aware application rather than disconnected tools.',
    ],
    architecture: {
      steps: [
        { name: 'Apply', detail: 'Role listings · work samples' },
        { name: 'Evaluate', detail: 'Screening · assessment · review' },
        { name: 'Operate', detail: 'Hours · shifts · check-ins' },
      ],
      notes: [
        'React frontend with routes for applicants, candidates, employees and managers; an Express API enforces access controls over Supabase Postgres and private document storage.',
        'Code-reading questions are scored deterministically on the server; work samples remain subject to human review. Submitted code is stored as text and never executed by the API.',
      ],
    },
    challenges: ['Make status actionable: unavailable API data is not silently represented as zero work.', 'Assessment automation with an explicit boundary: automated scoring must not substitute for human review.'],
    results: { title: 'Verified results', rows: [], notes: ['Production operating metrics and independent penetration-test results are not claimed.'] },
    limitations: [
      'Multi-tenant isolation has not been validated; Staffflow is configured as one organization workspace.',
      'Not a payroll-processing engine.',
      'Scheduling overlap prevention requires concurrent-write testing.',
      'A production coding-execution product would require a separately isolated judge.',
    ],
    stack: ['React', 'Express API', 'Supabase Postgres', 'Resend', 'RBAC', 'Vercel'],
    links: [
      { label: 'Visit Staffflow', href: 'https://staff-management-app-da8r.vercel.app/', kind: 'live' },
      { label: 'Case study', href: site('projects/staffflow.html'), kind: 'case-study' },
    ],
    shots: [
      { src: media('staffflow.jpg'), alt: 'Public Staffflow entry page', caption: 'Public entry page; no private employee or applicant records.', kind: 'screenshot' },
      { src: media('staffflow-diagram.svg'), alt: 'Staffflow workflow diagram', caption: 'Implementation-derived workflow; schematic, not an app screenshot.', kind: 'diagram' },
    ],
    sourceNote: 'Private repository — not linked.',
  },
  {
    id: 'transitops-m', name: 'TransitOps-M', category: 'Fleet state machine · Physical design constraints',
    tagline: 'Miniature buses reserving bays, confirming docking and recovering from faults, before any hardware.',
    status: 'prototype', statusText: 'Software prototype · CAD concept',
    evidence: 'Reviewed 23 October 2026 (snapshot ad34815)',
    overview: [
      'A miniature fleet concept (HO 1:87) with software rules for reserving a depot bay, confirming arrival and recovering from a stop. A command to return to a depot is not evidence that a vehicle has arrived.',
    ],
    architecture: {
      steps: [
        { name: 'Request', detail: 'Check availability, reserve the automated bay, mark returning' },
        { name: 'Confirm', detail: 'Require matching reservation and clear interlock, then assign occupancy' },
        { name: 'Dispatch', detail: 'Verify occupancy and release the bay' },
      ],
      notes: ['The dispatcher is independent of motors, sensors and charging; a caller injects mock docking confirmation.', 'An emergency stop faults moving vehicles and clears reservations. Clearing the interlock does not resume motion: a faulted bus must be reset deliberately.'],
    },
    challenges: ['Reservation and occupancy are separate state.', 'The CAD Depot B study (two active lanes, three staging slots, 280 × 280 mm) does not yet match the dispatcher’s one automated bay and two static bays.'],
    results: {
      title: 'Verification',
      rows: [{ label: 'Existing tests', value: '8 passed locally (python -m unittest discover -s tests -v)' }],
      notes: ['These checks establish modeled behavior, not physical safety.'],
    },
    limitations: ['No real motor or charging control; not fabrication-ready.', 'Software and CAD capacities are not yet aligned; swept paths and the selected chassis need validation.'],
    stack: ['Python dataclasses', 'State machine', 'FastAPI dashboard', 'FreeCAD macros'],
    links: [
      { label: 'Original simulator (browser-only)', href: site('full/transitops-m.html'), kind: 'demo' },
      { label: 'Source on GitHub', href: 'https://github.com/Tophacks/TransitOps-M', kind: 'github' },
      { label: 'Case study', href: site('projects/transitops-m.html'), kind: 'case-study' },
    ],
    shots: [
      { src: media('transitops-m.jpg'), alt: 'Public TransitOps-M project website', caption: 'Public project website, not footage of physical vehicles.', kind: 'screenshot' },
      { src: site('assets/depot-b-preview.svg'), alt: 'Depot B CAD concept preview', caption: 'Preliminary CAD layout illustration; physical hardware and clearances remain unvalidated.', kind: 'diagram' },
    ],
    sourceNote: 'Public repository.',
  },
  {
    id: 'vision', name: 'Person Detection', category: 'Earlier perception project · Desktop prototype',
    tagline: 'A camera-to-interface pipeline built around OpenCV’s pretrained HOG + SVM person detector.',
    status: 'prototype', statusText: 'Earlier desktop prototype · browser adaptation available',
    evidence: 'Reviewed 23 October 2026 (snapshot 96081f8)',
    overview: ['Camera acquisition and person detection proceed at different rates; this prototype separates capture and processing into worker threads, with a bounded queue and frame skipping.'],
    architecture: {
      steps: [
        { name: 'Capture', detail: 'Camera → queue of up to 5 frames' },
        { name: 'Detect', detail: 'Every third frame · HOG + SVM' },
        { name: 'Display', detail: 'Bounding boxes · audio alert' },
      ],
      notes: ['The browser adaptation uses TensorFlow.js COCO-SSD (a different pretrained detector), opt-in webcam or image upload, all on-device.'],
    },
    challenges: ['A speed–coverage trade-off: skipping frames and resizing reduce work but can miss brief appearances and small people.'],
    results: { title: 'Verified results', rows: [], notes: ['The repository contains no measured frame rate, latency benchmark or detection-accuracy evaluation.'] },
    limitations: ['Uses a pretrained detector; it is not a custom-trained vision model.', 'The desktop version needs Tkinter/OpenCV and a Windows-specific alert; it cannot run on a static site.'],
    stack: ['Python', 'OpenCV', 'Tkinter', 'Producer / consumer queue', 'TensorFlow.js (browser version)'],
    links: [
      { label: 'Try the browser detector', href: site('vision-app.html'), kind: 'demo' },
      { label: 'Source on GitHub', href: 'https://github.com/Tophacks/Real-Time-Person-Detection', kind: 'github' },
      { label: 'Case study', href: site('projects/vision.html'), kind: 'case-study' },
    ],
    shots: [{ src: media('vision-diagram.svg'), alt: 'Camera to detector processing diagram', caption: 'Source-grounded processing diagram. No real camera footage is shown.', kind: 'diagram' }],
    sourceNote: 'Public repository.',
  },
];

export interface Role {
  id: string; title: string; org: string; place?: string; period: string; start: string; end: string | 'present';
  state: 'upcoming' | 'ongoing'; kind: 'work' | 'education' | 'venture';
  summary: string; points: string[];
}

/** Chronological, newest/upcoming first. No role in the existing portfolio has finished, so none is shown as completed. */
export const roles: Role[] = [
  {
    id: 'infosys', title: 'Computer Engineering Intern — AI Agent Engineering', org: 'Infosys InStep', place: 'Bengaluru, India',
    period: 'January – April 2027', start: '2027-01', end: '2027-04', state: 'upcoming', kind: 'work',
    summary: 'Selected to join the Infosys CTO office, with a planned focus on AI agents and enterprise process automation.',
    points: ['Upcoming position: no internship work has been completed or is claimed.', 'Project responsibilities and outcomes will be updated after the internship begins.'],
  },
  {
    id: 'quadmates-founder', title: 'Founder & Developer', org: 'Quadmates', period: '2026 – present', start: '2026-01', end: 'present', state: 'ongoing', kind: 'venture',
    summary: 'Founded and developed a study-partner matching platform with an early beta user base.',
    points: [
      'Full-stack development with React, Node.js, Supabase and JavaScript across authentication, student profiles, matching and messaging.',
      'Improved message consistency through event reconciliation and atomic PostgreSQL read receipts (résumé reports a 70% latency reduction — an internal estimate).',
      'Résumé reports 56 successful Vercel production deployments during October–November 2026.',
      'Implemented first-party analytics, consent-based AI features and server-side request quotas.',
    ],
  },
  {
    id: 'uw-orbital', title: 'Business & Finance Team', org: 'UW Orbital', place: 'University of Waterloo',
    period: 'January 2026 – present', start: '2026-01', end: 'present', state: 'ongoing', kind: 'work',
    summary: 'Business & Finance Team member at UW Orbital, University of Waterloo, working on budget tracking and sponsor relationships.',
    points: ['Organized expense information and supported budget tracking in Excel.', 'Developing a Python workflow to reduce manual financial-data processing.', 'Negotiated external engineering and manufacturing support while coordinating plans with sponsor production schedules.'],
  },
  {
    id: 'uw', title: 'Honours Mathematical Physics (Co-op)', org: 'University of Waterloo', place: 'Waterloo, Canada',
    period: 'September 2025 – present', start: '2025-09', end: 'present', state: 'ongoing', kind: 'education',
    summary: 'Undergraduate student in Honours Mathematical Physics, co-operative education stream.',
    points: [],
  },
  {
    id: 'ottawa', title: 'Lifeguard & Swim Instructor', org: 'City of Ottawa', place: 'Aquatics', period: '2024 – present', start: '2024-01', end: 'present', state: 'ongoing', kind: 'work',
    summary: 'Aquatics lifeguard and swim instructor.', points: [],
  },
];

export interface Skill {
  id: string; name: string; blurb: string;
  /** project ids that the existing case studies cite as evidence */
  evidence: string[];
  /** honest scope note */
  note: string;
}

/** Skills are shown as an evidence graph (skill ↔ project), never as invented proficiency scores. */
export const skills: Skill[] = [
  { id: 'software', name: 'Software engineering', blurb: 'Testable systems with explicit limitations and written-down trade-offs.', evidence: ['quadmates', 'transitops', 'transitops-m', 'staffflow', 'kinora'], note: 'Eight case studies each document tests, snapshots reviewed and known defects.' },
  { id: 'ai', name: 'AI & agent engineering', blurb: 'Applied AI, evaluation and (from January 2027) enterprise AI-agent engineering.', evidence: ['kinora', 'cognitive-engine', 'mergerlab', 'neurosim'], note: 'The Infosys InStep AI-agent internship is upcoming; no completed agent work is claimed. No trained NeuroSim policy is claimed.' },
  { id: 'pyts', name: 'Python & TypeScript', blurb: 'Python for simulation, ML and tooling; TypeScript for products and interfaces.', evidence: ['transitops', 'mergerlab', 'neurosim', 'transitops-m', 'vision', 'kinora'], note: 'Python: TransitOps, NeuroSim, TransitOps-M, MergerLab, person detection. TypeScript: Kinora, MergerLab.' },
  { id: 'fullstack', name: 'Full-stack development', blurb: 'Client, API and database delivered together.', evidence: ['quadmates', 'staffflow', 'kinora', 'transitops'], note: 'React/Vite, Express, Next.js, FastAPI and Supabase across live and prototype products.' },
  { id: 'simulation', name: 'Computational simulation', blurb: 'Discrete-event, traffic and physics simulation with reproducible seeds.', evidence: ['transitops', 'neurosim', 'transitops-m'], note: 'TransitOps results come from a synthetic corridor, not live transit data.' },
  { id: 'autonomy', name: 'Autonomous systems', blurb: 'Control logic, state machines and reinforcement-learning environments, studied in simulation.', evidence: ['neurosim', 'transitops-m'], note: 'Simulation only: no hardware control, trained controller or flight validation is claimed.' },
  { id: 'security', name: 'Cybersecurity', blurb: 'Security-by-design in product architecture: row-level security, server-side checks, untrusted-input boundaries.', evidence: ['kinora', 'staffflow', 'quadmates'], note: 'Applied design practice. No penetration-test or independent audit result is claimed.' },
  { id: 'database', name: 'Database architecture', blurb: 'Postgres schemas with row-level security, atomic updates and dedicated table sets.', evidence: ['kinora', 'quadmates', 'staffflow'], note: 'Supabase Postgres. Multi-tenant isolation in Staffflow is not yet validated.' },
  { id: 'math', name: 'Mathematical modeling', blurb: 'Physics-based and statistical models, reward design and transparent heuristics.', evidence: ['neurosim', 'quadmates', 'mergerlab', 'cognitive-engine'], note: 'Backed by an Honours Mathematical Physics degree in progress. Kinora affect modelling is in development.' },
];

export interface Publication { title: string; kind: string; summary: string; href: string; external: boolean }

export const publications: Publication[] = [
  { title: 'Beyond Large Language Models: Rethinking…', kind: 'Article · Substack', summary: 'Published article on social intelligence, featured on the homepage. Title shortened from the article URL; open the article for the full title.', href: 'https://n23224.substack.com/p/beyond-large-language-models-rethinking', external: true },
  { title: 'MergerLab case study', kind: 'Research case study', summary: 'A chronological evaluation of AI-assisted merger-risk screening; the model abstained (“indeterminate”) and that is recorded as the result.', href: site('projects/mergerlab.html'), external: false },
  { title: 'TransitOps case study', kind: 'Engineering case study', summary: 'Baseline vs adaptive dispatch on a synthetic corridor; the adaptive policy did worse, and that is the finding.', href: site('projects/transitops.html'), external: false },
  { title: 'Engineering notebook', kind: 'Case-study index', summary: 'Evidence-led index of every project case study, with source snapshots and limitations.', href: site('engineering.html'), external: false },
];

export const researchInterests = [
  'Social intelligence in AI systems',
  'Evaluation under uncertainty, including when a model should abstain',
  'Simulation and reproducible experiments',
  'Reinforcement learning and control',
  'Character cognition and affect modelling',
];

export interface ResumeDoc { id: string; name: string; file: string; blurb: string; featured?: boolean }
export const resumes: ResumeDoc[] = [
  { id: 'ai', name: 'AI & Software Engineering', file: 'Software_Technical_resume-4.pdf', blurb: 'Featured · updated November 2026. Achievement-focused engineering résumé including the upcoming Infosys InStep internship.', featured: true },
  { id: 'swe', name: 'Software Engineering', file: 'Software_Technical_resume-3.pdf', blurb: 'Full-stack development, automation, computer vision and simulation.' },
  { id: 'biz', name: 'Business / General', file: 'Nate_s_resume-1.pdf', blurb: 'Entrepreneurship, product decisions, stakeholder communication and analytical problem-solving.' },
  { id: 'fin', name: 'Finance & Risk', file: 'Finance_Risk_resume.pdf', blurb: 'Budget tracking, financial-data organization, Python automation and process improvement.' },
];

export const person = {
  name: 'Nathaniel Powell',
  shortName: 'Nate Powell',
  title: 'Software, Simulation & Intelligent Systems',
  org: 'University of Waterloo',
  location: 'Waterloo, Canada',
  email: 'n2powell@uwaterloo.ca',
  github: 'https://github.com/Tophacks',
  substack: 'https://n23224.substack.com/p/beyond-large-language-models-rethinking',
  quadmates: 'https://quadmates.ca',
  intro: [
    'I’m a student at the University of Waterloo who builds social products, simulations and AI systems. I care about what a system does under real constraints, and I try to show the unfinished parts too.',
    'Build it, test it, say what happened.',
  ],
  interests: ['Full-stack products', '3D prototypes', 'Simulation', 'Applied AI', 'Evaluation'],
  outside: 'Outside software: competitive swimming with Swim Ottawa, climbing and piano.',
};

export interface SectionDef { id: string; code: string; label: string; subtitle: string; hotkey: string }

export const sections: SectionDef[] = [
  { id: 'about', code: 'PERSONNEL RECORDS', label: 'About', subtitle: 'Background · education · interests', hotkey: '1' },
  { id: 'skills', code: 'ENGINEERING SYSTEMS', label: 'Technical skills', subtitle: 'Capability evidence graph', hotkey: '2' },
  { id: 'experience', code: 'SERVICE RECORDS', label: 'Experience', subtitle: 'Chronological timeline', hotkey: '3' },
  { id: 'projects', code: 'RESEARCH & DEVELOPMENT', label: 'Projects', subtitle: 'Nine holographic modules', hotkey: '4' },
  { id: 'publications', code: 'RESEARCH ARCHIVES', label: 'Publications', subtitle: 'Articles · research interests', hotkey: '5' },
  { id: 'resume', code: 'PERSONNEL ARCHIVE', label: 'Résumé', subtitle: 'Four PDF versions', hotkey: '6' },
  { id: 'contact', code: 'COMMUNICATIONS', label: 'Contact', subtitle: 'Email · GitHub · links', hotkey: '7' },
];

export const DISCLAIMER = 'Unofficial Star Wars-inspired fan project. Not affiliated with, endorsed by or sponsored by Lucasfilm or Disney. All 3D assets, textures and sounds are original and procedurally generated.';
