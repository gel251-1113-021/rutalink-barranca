import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AuthProvider } from '../context/AuthContext';
import { ErrorBoundary } from '../components/ErrorBoundary';
import ToastContainer from '../components/V2/ToastContainer';

export const metadata: Metadata = {
  title: 'RutaLink Perú — Mapas Provinciales y Movilidad en Tiempo Real',
  description:
    'Plataforma peruana de mapas provinciales (196 provincias UBIGEO), navegación, Plus Codes y movilidad comunitaria segura.',
  manifest: '/manifest.json',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  themeColor: '#0D7A5F',
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans bg-[#F7F7F5] dark:bg-[#0F1215] text-[#14171A] dark:text-[#F3F5F7] h-[100dvh] min-h-[100dvh] w-full overflow-hidden antialiased selection:bg-[#0D7A5F]/20">
        <AuthProvider>
          <ErrorBoundary>
            {children}
            <ToastContainer />
          </ErrorBoundary>
        </AuthProvider>
      </body>
    </html>
  );
}
