import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, Fraunces, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  variable: '--font-plus-jakarta',
  subsets: ['latin'],
  display: 'swap',
  weight: ['400', '500', '600', '700'],
});

const fraunces = Fraunces({
  variable: '--font-fraunces',
  subsets: ['latin'],
  display: 'swap',
  weight: ['400', '500', '600', '700'],
  axes: ['SOFT', 'WONK', 'opsz'],
});

const jetbrainsMono = JetBrains_Mono({
  variable: '--font-jetbrains-mono',
  subsets: ['latin'],
  display: 'swap',
  weight: ['400', '500'],
});

export const metadata: Metadata = {
  title: 'Synthetica — Creative Strategy Engine for Indian Advertising',
  description:
    'AI-powered advertising strategy platform. Transform consumer intelligence into high-converting creative briefs for the Indian market.',
  keywords: [
    'advertising strategy',
    'creative strategy',
    'AI advertising',
    'Indian market',
    'CISE',
    'consumer intelligence',
    'ad creative',
  ],
  authors: [{ name: 'Bharath Digital' }],
  openGraph: {
    title: 'Synthetica — Creative Strategy Engine',
    description: 'Transform consumer intelligence into high-converting creative briefs',
    type: 'website',
    locale: 'en_IN',
    siteName: 'Synthetica',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Synthetica — Creative Strategy Engine',
    description: 'Transform consumer intelligence into high-converting creative briefs',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${fraunces.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-background antialiased">
        {children}
      </body>
    </html>
  );
}
