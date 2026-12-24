import styles from './Projects.module.css';

const projects = [
  {
    name: 'Capitol Hill Running Club',
    description: 'A home on the web for Seattle’s Capitol Hill Running Club.',
    stack: 'SvelteKit · TypeScript · Tailwind CSS',
    href: 'https://caphillrunclub.com',
  },
  {
    name: 'Who Added the Song',
    description: 'Guess which friend added each song to a shared Spotify playlist.',
    stack: 'Next.js · TypeScript · Tailwind CSS',
    href: 'https://github.com/andmarek/who-added-the-song',
  },
  {
    name: 'RetroRover',
    description: 'An open-source board for running team retrospectives.',
    stack: 'Next.js · TypeScript · DynamoDB · Socket.IO',
    href: 'https://github.com/andmarek/expf',
  },
  {
    name: 'pacequick.com',
    description: 'A quick pace calculator for runners.',
    stack: 'SvelteKit · AWS',
    href: 'https://pacequick.com',
  },
  {
    name: 'Auto-Commit-Message',
    description: 'A command-line tool that writes a commit message from your Git diff.',
    stack: 'Rust',
    href: 'https://github.com/andmarek/auto-commit-message',
  },
  {
    name: 'sshell',
    description: 'A small shell written in C.',
    stack: 'C',
    href: 'https://github.com/andmarek/sshell',
  },
  {
    name: 'VimSweep',
    description: 'Minesweeper with Vim-style controls.',
    stack: 'C++',
    href: 'https://github.com/andmarek/Vim-Sweep',
  },
];

export default function Projects() {
  return (
    <main id="projects" className={styles.sound}>
      <section aria-labelledby="projects-heading">
        <h1 id="projects-heading">projects</h1>
        <ul>
          {projects.map(({ name, description, stack, href }) => (
            <li key={href}>
              <a href={href} target="_blank" rel="noopener noreferrer">
                <h2>{name}</h2>
                <p>{description}</p>
                <small>{stack}</small>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
