import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'PromoTrack | ระบบติดตามและวิเคราะห์โปรโมชั่นคู่แข่ง',
  description: 'ระบบติดตาม สแกน และวิเคราะห์ราคาโปรโมชั่นคู่แข่งด้วยปัญญาประดิษฐ์',
  icons: {
    icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="10" fill="%230f2b5c"/><rect x="10" y="22" width="4" height="8" rx="1.5" fill="%23bae6fd"/><rect x="18" y="16" width="4" height="14" rx="1.5" fill="%2338bdf8"/><rect x="26" y="11" width="4" height="19" rx="1.5" fill="%23ffffff"/><path d="M10 18 L18 13 L23 15 L30 9" fill="none" stroke="%23fbbf24" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="30" cy="9" r="3" fill="%23fbbf24"/></svg>',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="th">
      <body className="min-h-screen bg-[#f4f7fb] text-slate-900 flex flex-col font-sans selection:bg-sky-600 selection:text-white">
        {children}
      </body>
    </html>
  );
}

