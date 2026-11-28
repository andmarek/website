'use client';

import Link from "next/link";
import React from "react";
import NavLink from "./navLink";
import { useTheme } from "../ThemeProvider";

export default function NavBar(): React.JSX.Element {
  const { theme, toggleTheme } = useTheme();
  const links = [
    ["home", "/"],
    ["about", "/about"],
    ["projects", "/projects"],
  ];

  return (
    <nav className="sticky top-0 bg-raisin-black/95 backdrop-blur-sm px-4 sm:px-6 py-3.5 sm:py-4 w-full z-50 transition-colors duration-250">
      <div className="max-w-4xl mx-auto flex flex-row justify-between items-center gap-2 sm:gap-4">
        <Link
          className="text-base sm:text-xl font-medium text-champagne-pink hover:text-papaya-whip transition-colors duration-200 tracking-tight shrink-0"
          href="/"
        >
          andmarek
        </Link>

        <div className="flex items-center gap-3 sm:gap-6">
          {links.map(([linkText, destination], index) => (
            <NavLink
              key={index}
              linkText={linkText}
              destination={destination}
            />
          ))}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="inline-flex items-center justify-center w-8 h-8 rounded-full text-cinereous hover:text-papaya-whip hover:bg-van-dyke/70 transition-colors duration-200"
          >
            {theme === 'dark' ? (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-4 h-4"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2" />
                <path d="M12 20v2" />
                <path d="m4.93 4.93 1.41 1.41" />
                <path d="m17.66 17.66 1.41 1.41" />
                <path d="M2 12h2" />
                <path d="M20 12h2" />
                <path d="m6.34 17.66-1.41 1.41" />
                <path d="m19.07 4.93-1.41 1.41" />
              </svg>
            ) : (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-4 h-4"
                aria-hidden="true"
              >
                <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
              </svg>
            )}
          </button>
        </div>
      </div>
    </nav>
  );
}
