import type { Metadata } from "next";
import { NotasHeader } from "@/components/Notas";
import { Colophon } from "@/components/Sections";
import { LegendaAvulsa } from "@/components/Manual";
import { Enhance } from "@/components/Enhance";
import { Icon } from "@/components/Icon";
import { Chamada, Trilha, frases } from "@/components/Paginas";
import { SITE_URL, STATUS_LABEL, SYSTEMS, SYSTEMS_INTRO } from "@/content/site";
import { AUTHOR, PUBLISHER, ldTexto } from "@/content/jsonld";

const descricao =
  "Dez sistemas da Autark, com o contexto de cada projeto: entregas para clientes, produtos próprios e demonstrações de agenda, delivery, CRM, IA e integrações.";

export const metadata: Metadata = {
  title: "Projetos e sistemas · Autark",
  description: descricao,
  alternates: { canonical: "/sistemas/" },
  openGraph: {
    type: "website",
    url: "/sistemas/",
    siteName: "Autark",
    locale: "pt_BR",
    title: "Projetos e sistemas · Autark",
    description: descricao,
    images: [{ url: "/og/sistemas.png", width: 1200, height: 630, alt: "Projetos e sistemas da Autark" }],
  },
  twitter: { card: "summary_large_image", images: ["/og/sistemas.png"] },
};

export default function SistemasPage() {
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: "Projetos e sistemas · Autark",
      url: `${SITE_URL}/sistemas/`,
      inLanguage: "pt-BR",
      description: descricao,
      author: AUTHOR,
      publisher: PUBLISHER,
      hasPart: SYSTEMS.map((s) => ({ "@type": "CreativeWork", name: s.name, url: `${SITE_URL}/sistemas/${s.slug}/` })),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Autark", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: "Sistemas", item: `${SITE_URL}/sistemas/` },
      ],
    },
  ];
  return (
    <>
      <NotasHeader secao={{ label: "Sistemas", href: "/sistemas/" }} />
      <main id="conteudo" className="notas-pag">
        <Trilha itens={[{ label: "Início", href: "/" }, { label: "Sistemas" }]} />
        <header className="notas-pag__cab">
          <p className="nota__kicker">
            <span className="nota__pilar">§4</span>
            <span>{SYSTEMS.length} sistemas, apresentação revisada em novembro de 2026</span>
          </p>
          <h1 className="notas-pag__t">Projetos e sistemas</h1>
          <p className="notas-pag__lede">{SYSTEMS_INTRO}</p>
        </header>
        <ol className="notas">
          {SYSTEMS.map((s) => (
            <li key={s.code} className="notas__item">
              <span className="notas__n">{s.code}</span>
              <div className="notas__corpo">
                <p className="notas__meta">
                  <span className={`status status--${s.status}`}>{STATUS_LABEL[s.status]}</span>
                  <span>{s.kind}</span>
                </p>
                <h2 className="notas__t">
                  <a href={`/sistemas/${s.slug}/`}>{s.name}</a>
                </h2>
                <p className="notas__lede">{frases(s.body)[0]}</p>
              </div>
              <Icon name="arrow-right" size={20} className="notas__seta" />
            </li>
          ))}
        </ol>
        <Chamada
          id="sistemas-cta-t"
          titulo="Quer conhecer um destes projetos?"
          texto="Me escreva sobre o que precisa. Envio exemplos e materiais que possam ser compartilhados, preservando os dados dos clientes."
          mensagem="Olá Alisson! Vi a lista de sistemas no site e quero ver um funcionando."
        />
        <LegendaAvulsa />
      </main>
      <Colophon capa="/#capa" />
      <Enhance />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldTexto(jsonLd) }} />
    </>
  );
}
