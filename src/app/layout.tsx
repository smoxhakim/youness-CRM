import type { Metadata, Viewport } from 'next';
import { Archivo, Archivo_Narrow } from 'next/font/google';
import './globals.css';
import { Providers } from '@/components/providers';

// Self-hosted at build time by next/font: no CDN request, no layout shift from
// a late font swap on a shop phone with poor signal.
const archivo = Archivo({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-archivo',
  display: 'swap'
});
const archivoNarrow = Archivo_Narrow({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-archivo-narrow',
  display: 'swap'
});

export const metadata: Metadata = {
  title: 'Wholesale CRM',
  description: 'Sales, inventory and invoicing for a wholesale clothing business'
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#101215' },
    { media: '(prefers-color-scheme: light)', color: '#f4f5f2' }
  ]
};

/**
 * Runs before first paint so a light-theme user never sees a dark flash.
 * Dark is the default, so the absence of a stored choice does nothing.
 */
const themeScript = `(function(){try{if(localStorage.getItem('crm-theme')==='light'){document.documentElement.setAttribute('data-theme','light')}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${archivo.variable} ${archivoNarrow.variable}`}
      // The inline script below sets data-theme before paint, which React
      // cannot know about when it diffs the server markup.
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
