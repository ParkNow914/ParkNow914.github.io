/* Comportamento comum das landings.
   Le o numero e o texto do WhatsApp de data- no <body>, entao a mesma logica
   serve as quatro paginas sem nenhuma duplicada. */

(function () {
  "use strict";

  // Vazio de proposito ate a conta de anuncios existir. Enquanto estiver
  // assim, nenhum script de terceiro e carregado e o banner nem aparece —
  // a pagina funciona igual, so nao mede.
  var PIXEL_ID = "";

  var CHAVE = "autark-consentimento";
  // Numero e mensagem vem do <body data-zap data-msg>: a mesma logica serve as
  // quatro landings sem nenhuma copia.
  var ZAP = document.body.dataset.zap || "5512991743827";
  var MSG = document.body.dataset.msg || "Ola Alisson! Vim pelo site da Autark.";

  // ---------- de qual anuncio a pessoa veio ----------
  // Sem isto, todo lead chega identico no WhatsApp e nao da pra saber qual
  // criativo pagou por ele. Com isto, a origem vem escrita na mensagem.
  // A marca fica guardada na aba com a mesma chave e a mesma ordem do site
  // (site/src/lib/origin.ts), para valer tambem nas paginas seguintes.
  var ORIGEM = "autark-origem";
  function origem() {
    try {
      var q = new URLSearchParams(location.search);
      var partes = ["utm_source", "utm_medium", "utm_campaign", "utm_content"]
        .map(function (k) { return q.get(k); })
        .filter(Boolean);
      if (!partes.length) return sessionStorage.getItem(ORIGEM) || "";
      var marca = "\n\n[" + partes.join("/") + "]";
      try { sessionStorage.setItem(ORIGEM, marca); } catch (e) { /* modo privado */ }
      return marca;
    } catch (e) { return ""; }
  }

  var texto = MSG + origem();
  var href = "https://wa.me/" + ZAP + "?text=" + encodeURIComponent(texto);
  ["cta-topo", "cta-fim"].forEach(function (id) {
    var a = document.getElementById(id);
    if (a) a.href = href;
  });

  // "Ver o preco" se identifica como lp/<pagina>. Quem veio de anuncio ja tem
  // origem, e ela vale mais: o link leva a busca do anuncio no lugar da dele.
  if (origem()) {
    document.querySelectorAll('a[href*="utm_source=lp"]').forEach(function (a) {
      a.search = location.search;
    });
  }

  // ---------- consentimento ----------
  function carregarPixel() {
    if (!PIXEL_ID) return;
    /* eslint-disable */
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
    n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
    n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
    t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}
    (window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
    /* eslint-enable */
    window.fbq("init", PIXEL_ID);
    window.fbq("track", "PageView");

    ["cta-topo", "cta-fim"].forEach(function (id) {
      var a = document.getElementById(id);
      if (a) a.addEventListener("click", function () { window.fbq("track", "Contact"); });
    });
  }

  var banner = document.getElementById("consentimento");
  var escolha = null;
  try { escolha = localStorage.getItem(CHAVE); } catch (e) { escolha = null; }

  if (!PIXEL_ID) {
    // nada a consentir: sem medicao, sem banner
  } else if (escolha === "sim") {
    carregarPixel();
  } else if (escolha !== "nao") {
    banner.classList.add("visivel");
  }

  function responder(valor) {
    try { localStorage.setItem(CHAVE, valor); } catch (e) { /* modo privado */ }
    banner.classList.remove("visivel");
    if (valor === "sim") carregarPixel();
  }
  var sim = document.getElementById("aceitar");
  var nao = document.getElementById("recusar");
  if (sim) sim.addEventListener("click", function () { responder("sim"); });
  if (nao) nao.addEventListener("click", function () { responder("nao"); });
})();
