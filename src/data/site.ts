/**
 * Who the page is about. Everything wrapped in placeholder(...) is a stand-in:
 * replace it with a plain string ('Like this') when you have the real text.
 */
import { placeholder, type Text } from '../lib/text';

export interface Site {
  url: string;
  /** Brand in the header and the browser tab. */
  handle: string;
  name: Text;
  role: Text;
  /** One line under your name. */
  pitch: Text;
  /** The About section, one string per paragraph. */
  bio: Text[];
  /** Short points under the bio. Drafted from the project READMEs; edit freely. */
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
  name: placeholder('Your Name'),
  role: placeholder('Software developer'),
  pitch: placeholder('I build AI products that are measured, tested and deployed.'),
  bio: [
    placeholder(
      'A short paragraph about you: what you work on, what you are looking for, and where you are based.',
    ),
    'Several of these projects started as coursework in the Johns Hopkins Applied Generative AI program. I rebuilt them into deployed, tested products.',
  ],
  approach: [
    {
      title: 'Measured',
      text: 'The AI projects ship with evaluations and publish what they found: retrieval hit rates, claim support, agreement with hand labels.',
    },
    {
      title: 'Careful with users',
      text: 'Yesterbox never sends email, the RAG chatbot refuses when the documents don’t cover a question, and Compete fact-checks every claim against its source.',
    },
    {
      title: 'Self-hosted',
      text: 'The live apps run in locked-down Docker containers on one DigitalOcean droplet, behind a shared Caddy edge with automatic HTTPS.',
    },
  ],
  github: 'https://github.com/moosecodes',
  contact: { label: 'Contact', href: placeholder('mailto:you@example.com') },
  repo: 'https://github.com/moosecodes/moosecodes-site',
};
