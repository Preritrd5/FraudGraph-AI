import type { Metadata, Viewport } from "next";
import { Outfit, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { AppProviders } from "@/components/providers/AppProviders";
import { ToastProvider } from "@/components/ui/FeedbackStates";

const outfit = Outfit({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-heading",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "FraudGraph AI — Explainable Financial Fraud Intelligence",
    template: "%s | FraudGraph AI",
  },
  description:
    "Explore financial anomaly detection, graph-based account analysis, explainable machine learning and evidence-driven investigations with FraudGraph AI.",
  openGraph: {
    title: "FraudGraph AI — Explainable Financial Fraud Intelligence",
    description:
      "Detect anomalies, uncover connected financial networks, and investigate suspicious transaction patterns with Scikit-learn One-Class SVM, NetworkX, and 3-layer Explainable AI.",
    type: "website",
    siteName: "FraudGraph AI",
  },
  twitter: {
    card: "summary",
    title: "FraudGraph AI — Explainable Financial Fraud Intelligence",
    description:
      "Explainable financial anomaly detection and 2D/3D graph investigation platform.",
  },
  icons: {
    icon: "/brand-mark.svg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="arctic"
      className={`${outfit.variable} ${inter.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body>
        <AppProviders>
          <ToastProvider>{children}</ToastProvider>
        </AppProviders>
      </body>
    </html>
  );
}
