'use client';

import Link from "next/link";
import DynamicText from "./dynamicText";

const SOCIAL_LINKS = [
  { href: "https://github.com/andmarek", label: "github" },
  { href: "https://twitter.com/AndrewMarek", label: "twitter" },
  { href: "https://www.strava.com/athletes/16371872", label: "strava" },
  { href: "https://www.linkedin.com/in/andmarek/", label: "linkedin" },
];

export default function Hero(): React.JSX.Element {
  return (
    <section className="text-champagne-pink w-full px-5 sm:px-6 pt-10 pb-16 sm:pt-14 sm:pb-20">
      <div className="max-w-3xl mx-auto space-y-7">
        <div>
          <h1 className="text-4xl sm:text-5xl font-medium text-papaya-whip tracking-tighter">
            Andrew Marek
          </h1>
          <DynamicText />
        </div>

        <div className="space-y-4 text-base leading-relaxed max-w-prose">
          <p className="text-champagne-pink">
            Software engineer in Seattle building analytics tools at Optum. Originally from Chicago,
            studied software engineering at Iowa State, and spend most mornings running with the{" "}
            <Link
              href="https://caphillrunclub.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-papaya-whip hover:text-champagne-pink transition-colors underline underline-offset-4 decoration-wenge/50 hover:decoration-papaya-whip"
            >
              Capitol Hill Running Club
            </Link>
            .
          </p>
          <p className="text-cinereous">
            Outside of work I build small web apps, running utilities, and CLI tools — browse a few
            in{" "}
            <Link
              href="/projects"
              className="text-papaya-whip hover:text-champagne-pink transition-colors underline underline-offset-4 decoration-wenge/50 hover:decoration-papaya-whip"
            >
              projects
            </Link>{" "}
            or see what&apos;s in rotation on{" "}
            <Link
              href="/about"
              className="text-papaya-whip hover:text-champagne-pink transition-colors underline underline-offset-4 decoration-wenge/50 hover:decoration-papaya-whip"
            >
              about
            </Link>
            .
          </p>
        </div>

        <div className="pt-6 border-t border-wenge/35 flex flex-wrap items-center gap-6">
          {SOCIAL_LINKS.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm sm:text-base text-cinereous hover:text-papaya-whip transition-colors duration-200"
            >
              {item.label}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
