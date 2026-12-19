import type { Metadata } from "next";
import { JetBrains_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { AudioProvider } from "@/context/AudioContext";
import GlobalPlayer from "@/components/GlobalPlayer";
import Presence from "@/components/Presence";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-grotesk",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://streamz.lol'),
  title: {
    template: '%s | Streamz',
    default: 'Streamz — Live Electronic Music DJ Streams',
  },
  alternates: {
    canonical: '/',
  },
  description: "Tune into live DJ sets, discover deep house, techno, trance, and breakbeats. Listen ad-free on Streamz.",
  keywords: ["live dj", "electronic music", "streaming", "techno", "trance", "house", "dubstep", "breakbeats", "drum & bass", "mixxx"],
  openGraph: {
    title: 'Streamz — Live Electronic Music',
    description: 'Tune into live DJ sets, discover new music, and connect with DJs from around the world.',
    url: process.env.NEXT_PUBLIC_SITE_URL || 'https://streamz.lol',
    siteName: 'Streamz',
    images: [
      {
        url: `${(process.env.NEXT_PUBLIC_SITE_URL || 'https://streamz.lol').replace(/\/$/, '')}/art/1.png`,
        width: 800,
        height: 600,
      },
    ],
    locale: 'en_US',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Streamz — Live DJ Streams',
    description: 'Listen to live DJ sets across all electronic genres.',
    images: [`${(process.env.NEXT_PUBLIC_SITE_URL || 'https://streamz.lol').replace(/\/$/, '')}/art/1.png`],
  },
  robots: {
    index: true,
    follow: true,
  }
};

const themeBoot = `(function(){try{var t=localStorage.getItem('streamz-theme');if(t==='neon'||t==='cyber')t='dark';if(t==='light'||t==='mono'||t==='dark')document.documentElement.setAttribute('data-theme',t);}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" className={`${spaceGrotesk.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBoot }} />
      </head>
      <body>
        <AudioProvider>
          <Presence />
          {children}
          <GlobalPlayer />
        </AudioProvider>
      </body>
    </html>
  );
}
