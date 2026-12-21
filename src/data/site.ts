/**
 * Who the page is about. Everything wrapped in placeholder(...) is a stand-in:
 * replace it with a plain string ('Like this') when you have the real text.
 */
import type { Text } from '../lib/text';

const GITHUB = 'https://github.com/moosecodes';

export interface Site {
  url: string;
  /** Brand in the header and the browser tab. */
  handle: string;
  name: Text;
  role: Text;
  /** One line under your name. */
  pitch: 'More than ten years building web systems for healthcare, SaaS and enterprise. Now I build AI products that are measured, tested and deployed.',
  bio: [
    'I’m a senior software engineer with more than ten years on high-volume web teams, much of it in healthcare and other regulated environments. At ADP I was a core contributor to StandOut, designing its APIs end to end and building the component library for the whole app. At the American Medical Association I designed, built and deployed the Plexus and Cortex platforms on my own, used by physicians nationally and internationally, and received the Above and Beyond Award. At Amadeus Hospitality I was lead front-end developer on a 30-person team across three offices, owning sites for Four Seasons, Hilton and The Cosmopolitan.',
    'Since 2021 I’ve worked as an independent consultant. On contract at Tebra I built Vue micro-frontends for a Laravel platform that serves hundreds of medical practices, and at RexMD I led a two-person team building a questionnaire builder. I also earned two Johns Hopkins certificates, in Applied Generative AI and Generative AI for Practitioners. Several of the projects above began as that coursework, and I rebuilt them into deployed, tested products. I’m now studying for CompTIA Security+. I came to software from science, with a biology degree from DePaul, a co-authored paper in the Journal of Macromolecular Science and two years as a research specialist in a University of Chicago neuroscience lab. I still treat AI work as an experiment: build it, measure it, report what I found.',
    'I’m based in Chicago and looking for a role in AI engineering or full-stack development, building LLM features that are measured and safe to ship.',
  ],
  approach: { title: string; text: string }[];
  github: string;
  /** Contact link: a mailto:, a contact page or a profile URL. */
  contact: { label: string; href: Text };
  /** This site's own source, linked in the footer. */
  repo: string;
}

export const site: Site = {
  url: 'https://moosecodes.net',
  handle: 'moosecodes',
  name: 'MooseCodes',
  role: 'Senior software engineer · Full-stack and generative AI',
  pitch: 'Eight years building full-stack systems for healthcare, SaaS and enterprise. Now I build AI products that are measured, tested and deployed.',
  bio: [
    'I’m a senior software engineer with 8 years of experience building and scaling full-stack and backend systems, much of it in healthcare IT and other regulated environments. At Tebra I built Vue micro-frontends for a Laravel platform that serves hundreds of medical practices; at ADP I designed StandOut’s APIs end to end; at the American Medical Association I built and deployed the Plexus and Cortex platforms on my own and received the Above and Beyond Award; and at Amadeus Hospitality I led front-end work for brands including Four Seasons and Hilton.',
    'Since 2022 I’ve worked independently as SentinelCore Labs, integrating AI services into existing backends, and earned two Johns Hopkins certificates in generative AI. Several of the projects above began as that coursework; I rebuilt them into deployed, tested products. I came to software from science, with a biology degree, a published paper and two years in a University of Chicago neuroscience lab, and I still treat AI work as an experiment: build it, measure it, report what I found.',
    'I’m looking for a role in AI engineering or full-stack development, building LLM features that are measured and safe to ship.',
  ],
  approach: [
    {
      title: 'Measured',
      text: 'The AI projects ship with evaluations and publish what they found: retrieval hit rates, claim support, agreement with hand labels.',
    },
    {
      title: 'Careful with users',
      text: 'Years of healthcare and enterprise work show in the AI projects: Yesterbox never sends email, the RAG chatbot refuses when the documents don’t cover a question, and Compete fact-checks every claim against its source.',
    },
    {
      title: 'End to end',
      text: 'From database and API design to the interface and the server: the live apps run in locked-down Docker containers on one DigitalOcean droplet, behind a shared Caddy edge with automatic HTTPS.',
    },
  ],
  github: GITHUB,
  contact: { label: 'LinkedIn', href: 'https://www.linkedin.com/in/mustafaishaq' },
  repo: 'https://github.com/moosecodes/moosecodes-site',
};
