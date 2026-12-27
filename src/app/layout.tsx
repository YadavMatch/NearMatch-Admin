import { Eclipse } from '@/components/eclipse';
import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import type { ReactNode } from 'react';

import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'NearMatch Admin — Owner Command Portal',
  description:
    'Private owner engineering dashboard for NearMatch analytics, subscribers, reviews, complaints, live config, and release history.',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'NM Admin', statusBarStyle: 'black' },
  icons: { apple: '/admin-180.png', icon: '/admin-192.png' },
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable} dark`}>
      <body className="min-h-screen font-sans eng-grid selection:bg-[#d1674a]/30 selection:text-white">
        <Eclipse />
        {children}
      </body>
    </html>
  );
}
