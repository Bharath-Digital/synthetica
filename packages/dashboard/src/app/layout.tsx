import type { Metadata } from 'next';
import { Space_Grotesk, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const spaceGrotesk = Space_Grotesk({
  variable: '--font-space-grotesk',
  subsets: ['latin'],
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  variable: '--font-jetbrains-mono',
  subsets: ['latin'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Synthetica - Creative Strategy Engine',
  description: 'AI-powered advertising strategy platform built for the Indian market',
  keywords: ['advertising', 'strategy', 'AI', 'India', 'marketing', 'creative'],
  authors: [{ name: 'Bharath Digital' }],
  openGraph: {
    title: 'Synthetica - Creative Strategy Engine',
    description: 'AI-powered advertising strategy platform built for the Indian market',
    type: 'website',
    locale: 'en_IN',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${spaceGrotesk.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen bg-background antialiased">
        {children}
      </body>
    </html>
  );
}
