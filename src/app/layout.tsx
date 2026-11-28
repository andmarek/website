import './globals.css'
import type { Metadata } from 'next'
import DioramaHeader from "../components/DioramaHeader";
import NavBar from "../components/NavBar";
import { ThemeProvider } from "../components/ThemeProvider";
import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import { Analytics } from "@vercel/analytics/react"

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
    var theme = (q === 'light' || q === 'dark') ? q : (stored === 'light' || stored === 'dark') ? stored : 'dark';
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
    <html lang="en" data-theme="dark" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <head>
        <title>andmarek</title>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className={`${GeistSans.className} antialiased bg-raisin-black`}>
        <ThemeProvider>
          <DioramaHeader homeOnly showStyleSwitcher style="woodblock" />
          <NavBar />
          {children}
          <Analytics />
        </ThemeProvider>
      </body>
    </html>
  )
}
