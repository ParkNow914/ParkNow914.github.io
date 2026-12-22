import type { Metadata, Viewport } from "next";
import { geologica, sofia } from "./fonts";
import { SITE_URL } from "@/content/site";
import "./globals.css";
import "./prancha.css";

const title = "Autark · Sistemas que trabalham sozinhos enquanto você cresce";
const description =
  "A Autark instala atendimento de WhatsApp com IA, SaaS completos e integrações que tiram o trabalho manual do seu negócio. Sistemas reais em produção, testados antes de ir ao ar. Por Alisson Santos.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title,
  description,
  applicationName: "Autark",
  authors: [{ name: "Alisson Santos", url: SITE_URL }],
  alternates: { canonical: "/" },
  robots: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "Autark",
    locale: "pt_BR",
    title: "Autark · Sistemas que trabalham sozinhos enquanto você cresce",
    description:
      "Atendimento de WhatsApp com IA, SaaS completos e sistemas em produção real. Nota 5.0, com 100% de recomendação. Por Alisson Santos.",
    images: [{ url: "/marca/og-prancha.png", width: 1200, height: 630, alt: "Prancha técnica da Autark: sistemas que trabalham sozinhos enquanto você cresce, com responsável técnico Alisson Santos." }],
  },
  twitter: { card: "summary_large_image", images: ["/marca/og-prancha.png"] },
  // Declarados aqui, e não como arquivos em app/: com favicon.ico e icon.svg em
  // app/, o Next só punha o .ico no <head>. O .ico leva sizes="32x32" (e não
  // "any") para o Chrome preferir o SVG; os dois saem de scripts/icones.mjs.
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "32x32" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    apple: "/marca/apple-touch-icon.png",
  },
  referrer: "strict-origin-when-cross-origin",
};

// A política de segurança (CSP) não aparece aqui de propósito: ela leva o hash de
// cada script da página pronta, então quem escreve a <meta> é scripts/csp.mjs, no
// fim do build. Pelo React ela seria recriada na hidratação, sem os hashes.

export const viewport: Viewport = {
  themeColor: "#edf0ef",
  colorScheme: "light",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${geologica.variable} ${sofia.variable}`}>
      <body>
        <a className="skip" href="#conteudo">
          Pular para o conteúdo
        </a>
        {children}
      </body>
    </html>
  );
}
