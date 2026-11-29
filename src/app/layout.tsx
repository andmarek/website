import './globals.css'
import type { Metadata } from 'next'
import DioramaHeader from "../components/DioramaHeader";
import NavBar from "../components/NavBar";
import { ThemeProvider } from "../components/ThemeProvider";
import { Newsreader } from 'next/font/google';
import { GeistMono } from 'geist/font/mono';
import { Analytics } from "@vercel/analytics/react"

const newsreader = Newsreader({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  variable: '--font-serif',
});

export const metadata: Metadata = {
  title: 'Andrew Marek',
  description: "Andrew Marek's personal website",
}

const THEME_INIT_SCRIPT = `
(function () {
  try {
    var params = new URLSearchParams(window.location.search);
    var q = params.get('theme');
    var stored = window.localStorage.getItem('andmarek-theme');
    var system = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    var theme = (q === 'light' || q === 'dark') ? q : (stored === 'light' || stored === 'dark') ? stored : system;
    document.documentElement.setAttribute('data-theme', theme);
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning className={`${newsreader.variable} ${GeistMono.variable}`}>
      <head>
        <title>andmarek</title>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className={`${newsreader.className} antialiased bg-raisin-black`}>
        <ThemeProvider>
          <DioramaHeader homeOnly showStyleSwitcher style="kerry" />
          <NavBar />
          {children}
          <Analytics />
        </ThemeProvider>
      </body>
    </html>
  )
}
