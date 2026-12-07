import { Atkinson_Hyperlegible_Next } from 'next/font/google';
import './globals.css';
import { ThemeProvider } from '@/components/ThemeProvider';
import AppShell from '@/components/AppShell';

// Atkinson Hyperlegible: designed for readability. Self-hosted by next/font at build time.
const font = Atkinson_Hyperlegible_Next({
  subsets: ['latin'],
  variable: '--font-atkinson',
  adjustFontFallback: false, // Next has no fallback metrics for this font
});

export const metadata = {
  title: 'Work Tracker',
  description: 'A simple work tracker that helps at review time',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={font.variable} suppressHydrationWarning>
      <body className={font.className}>
        <ThemeProvider>
          <AppShell>{children}</AppShell>
        </ThemeProvider>
      </body>
    </html>
  );
}
