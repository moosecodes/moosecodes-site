/**
 * Every project on the page. This file is the only place to change:
 *
 * - Add a project: add an entry (give it the next `order`).
 * - Reorder: change the `order` numbers (lowest first).
 * - Put one live: add its `liveUrl`. Until then its card shows only the Source link.
 *   `liveLabel` changes the button's text (default "Live site"), e.g. for a store listing.
 * - Best fit: `bestFit`, the kind of role the project speaks to most, shown on the card.
 * - AI / ML skills: optional `aiSkills`, shown under their own heading on the card.
 *   Keep each one to something the project's README shows.
 * - Screenshot: put the file in src/assets/projects/ and set `image` to its file
 *   name, with `imageAlt`. Without one, the card shows a pattern and `icon`.
 *
 * tests/data.test.ts checks every URL and image here.
 */

export type ProjectIcon = 'lock' | 'heart' | 'spark' | 'code';

export interface Project {
  /** Unique, lowercase, used for anchors and the generated pattern. */
  slug: string;
  name: string;
  /** A short label above the name, e.g. "Browser extension". */
  kind?: string;
  /** One sentence. */
  summary: string;
  /** The role this project best shows you can do, e.g. "AI Engineer · agentic systems". */
  bestFit: string;
  /** Two or three short points. */
  highlights: string[];
  /** Optional: two to four AI / ML skills the project shows, for the "AI / ML skills" list. */
  aiSkills?: string[];
  stack: string[];
  /** https URL of the running app. Leave out until it is live. */
  liveUrl?: string;
  /** The live link's button text. Default "Live site". */
  liveLabel?: string;
  sourceUrl: string;
  /** File name in src/assets/projects/. */
  image?: string;
  /** Required with `image`: what the screenshot shows. */
  imageAlt?: string;
  /** Shown on the pattern when there is no image. */
  icon?: ProjectIcon;
  /** Optional note about where the project came from. */
  origin?: string;
  /** Lower comes first. */
  order: number;
  /** Featured projects get a full-width card. */
  featured?: boolean;
}

export const projects: Project[] = [
  {
    slug: 'compete',
    name: 'Compete',
    kind: 'Multi-agent AI · SaaS',
    summary:
      'AI competitor analysis: a team of agents researches a company and its rivals on the live web, then writes a cited report that is fact-checked claim by claim.',
    bestFit: 'AI Engineer · multi-agent systems and LLM evaluation',
    highlights: [
      'Parallel LangGraph agents research every company at once, and a fact-checker tests each claim against its source.',
      'About 98 s and $0.43 a report. 85% of claims are backed by their sources as first written; an independent judge supports 82%.',
      'A full product: accounts, Stripe billing, a public REST API, battlecards and daily Signals tracking.',
    ],
    aiSkills: [
      'Multi-agent orchestration in LangGraph: a planner, parallel tool-using researchers, a writer and a fact-checker.',
      'RAG over each run’s evidence with OpenAI embeddings, and claim-level fact-checking against cited passages.',
      'Eval-driven development: a 12-case regression suite, 3 runs per change, and an independent judge on a stronger model.',
      'LLM cost engineering: per-role model choice and a search budget enforced in code.',
    ],
    stack: ['Python', 'FastAPI', 'LangGraph', 'OpenAI', 'Tavily', 'Redis', 'arq', 'React 19', 'TypeScript', 'Tailwind 4'],
    liveUrl: 'https://compete.moosecodes.net',
    sourceUrl: 'https://github.com/moosecodes/competitor-analysis',
    image: 'compete.png',
    imageAlt:
      'Competitive positioning from a Compete report: a radar chart of Anthropic PBC against Google DeepMind on six dimensions, and every company ranked by average score.',
    order: 1,
    featured: true,
  },
  {
    slug: 'yesterbox',
    name: 'Yesterbox',
    kind: 'AI assistant · Gmail',
    summary:
      'AI-assisted Gmail review that prioritizes recent mail, pulls out requests and deadlines, and drafts replies you can edit.',
    bestFit: 'Applied AI / AI Product Engineer · LLM features in a product',
    highlights: [
      'It never sends email: you deliberately save a Gmail draft.',
      'Extracts requests and deadlines from each message and proposes an editable reply.',
      'Google sign-in, background assessment jobs, and usage and cost metrics.',
    ],
    aiSkills: [
      'LLM classification and extraction with validated structured output: priority, reply-needed, requests and deadlines.',
      'Grounded reply drafting with quality gates for unsupported claims, and email treated as untrusted input.',
      'Offline-first evals behind a spend cap: triage macro-F1 0.97 and reply drafting with prompt-injection and no-invention checks.',
      'Human-in-the-loop design: the model proposes, a person decides.',
    ],
    stack: ['React', 'TypeScript', 'FastAPI', 'Python', 'Gmail API'],
    liveUrl: 'https://yesterbox.moosecodes.net',
    sourceUrl: 'https://github.com/moosecodes/midterm-proj-yesterbox',
    image: 'yesterbox.png',
    imageAlt:
      'The Yesterbox sign-in page: “Make room for what matters”, a Continue with Google button and the promise that it never sends email.',
    origin: 'Started as Johns Hopkins coursework',
    order: 2,
  },
  {
    slug: 'rag-chatbot',
    name: 'RAG Chatbot',
    kind: 'Retrieval-augmented Q&A',
    summary:
      'Ask questions of your own PDF, Word, Excel and ZIP files and get streamed answers cited by document and page.',
    bestFit: 'ML / AI Engineer · retrieval, search and RAG',
    highlights: [
      'View in PDF opens the cited page with the passage highlighted.',
      'Refuses when the documents don’t cover the question.',
      'Measured on a 407-page book: retrieval hit@5 100%, faithfulness 5.0/5.',
    ],
    aiSkills: [
      'Hybrid retrieval: BM25 and embeddings fused by reciprocal rank fusion, compared with dense, keyword and LLM-reranked modes.',
      'Token-aware chunking, follow-up condensing, multi-part question splitting and a relevance threshold for refusals.',
      'IR and LLM evaluation: hit@k, MRR, precision, recall and nDCG, an LLM judge on a stronger model, and an adversarial set.',
      'An offline retrieval regression test in CI, replayed from recorded embeddings.',
    ],
    stack: ['React', 'FastAPI', 'Python', 'Google sign-in'],
    liveUrl: 'https://rag-chatbot.moosecodes.net',
    sourceUrl: 'https://github.com/moosecodes/rag-qa-chatbot',
    image: 'rag-chatbot.png',
    imageAlt:
      'The RAG Chatbot demo: a question about comparing two classifiers, a cited answer, and the sources panel with relevance scores.',
    origin: 'Started as Johns Hopkins coursework',
    order: 3,
  },
  {
    slug: 'talent-match',
    name: 'Talent Match',
    kind: 'AI resume screening',
    summary:
      'Pulls the real requirements out of a job description, then scores each resume 0–100 and ranks the candidates.',
    bestFit: 'Applied LLM Engineer · structured extraction and model evaluation',
    highlights: [
      'Strong matches, gaps, red flags and a recommendation for every candidate, with CSV export.',
      'Builds an honest tailored resume with before and after fit scores.',
      'Agrees with hand labels on 20 of 21 clear-cut cases.',
    ],
    aiSkills: [
      'Structured extraction and scoring with Pydantic schemas and LangChain structured output, with targeted retries.',
      'Model evaluation and selection: consistency, hard-requirement and hand-label checks across several models.',
      'Evidence-based prompting, plus code that checks generated resumes against their sources.',
      'Responsible-AI awareness: documented bias and prompt-injection risks and hiring regulations.',
    ],
    stack: ['Python', 'FastAPI', 'React', 'OpenAI'],
    liveUrl: 'https://talent.moosecodes.net',
    sourceUrl: 'https://github.com/moosecodes/talent-match',
    image: 'talent-match.png',
    imageAlt:
      'Talent Match demo results: 200 candidates screened for a Senior/Staff AI Engineer role, with the top three candidates’ scores.',
    origin: 'Started as Johns Hopkins coursework',
    order: 4,
  },
  {
    slug: 'tiktok-hangman',
    name: 'TikTok LIVE Hangman',
    kind: 'Live-stream game',
    summary:
      'Hangman played by a TikTok LIVE audience: viewers guess letters in chat, and the game runs as a 16:9 overlay in LIVE Studio.',
    bestFit: 'Full-stack Engineer · real-time apps',
    highlights: [
      'A Node server reads live chat and keeps the overlay and a separate control panel in sync over WebSockets.',
      'Per-viewer cooldowns, typo-tolerant solves, and per-stream and all-time scoreboards.',
      'Builds new subjects from a Tavily web search, including phrases and clues from the past day’s news.',
    ],
    aiSkills: [
      'A local LLM co-host on Ollama: short commentary after big moments and three graded hints per round.',
      'Output guardrails: the model never sees the answer mid-round, and any line containing an answer word is discarded.',
      'Graceful degradation: if the model is slow, missing or fails, the game carries on without it.',
    ],
    stack: ['Node.js', 'WebSockets', 'Ollama', 'Tavily', 'node:test'],
    sourceUrl: 'https://github.com/moosecodes/tiktok-hangman',
    image: 'hangman.png',
    imageAlt:
      'The Hangman stream overlay mid-round: the idiom PIECE OF CAKE partly revealed, the hangman drawing, lives left, the latest guesses and a scoreboard.',
    order: 5,
  },
  {
    slug: 'secure-password-manager',
    name: 'Secure Password Manager',
    kind: 'Python · CLI and web',
    summary: 'A Python password manager with a master-password vault, encrypted with Argon2id and AES-GCM.',
    bestFit: 'Backend / Security Engineer · Python and cryptography',
    highlights: [
      'Argon2id key derivation and AES-GCM 256-bit encryption, with a per-vault salt and nonce.',
      'Strong password generator; add, rotate and delete entries with password history.',
      'Atomic saves, a rotating security log, CLI and Flask interfaces, and a pytest suite.',
    ],
    stack: ['Python', 'Flask', 'Argon2id', 'AES-GCM', 'pytest'],
    sourceUrl: 'https://github.com/moosecodes/secure-passwords-manager',
    icon: 'lock',
    order: 6,
  },
  {
    slug: 'tiktok-live-liker',
    name: 'TikTok Live Liker',
    kind: 'Browser extension',
    summary: 'A Chrome and Brave extension that runs configurable batches of likes on TikTok Live.',
    bestFit: 'Frontend Engineer · browser extensions',
    highlights: [
      'Count, timed and daily-goal modes, with pacing presets and randomized delays.',
      'A side panel, per-creator profiles and caps, and session, daily and lifetime statistics with charts.',
      'Runs only on TikTok Live pages, with no server and no credentials.',
    ],
    stack: ['JavaScript', 'Manifest V3', 'Chrome', 'Brave'],
    liveUrl: 'https://chromewebstore.google.com/detail/tiktok-auto-liker/komoaajjeiaimmcmfbofpfdckiimmgag',
    liveLabel: 'Chrome Web Store',
    sourceUrl: 'https://github.com/moosecodes/tt-liker',
    icon: 'heart',
    order: 7,
  },
];

/** Projects in display order. */
export const orderedProjects = (): Project[] => [...projects].sort((a, b) => a.order - b.order);
