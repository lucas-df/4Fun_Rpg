import { ViewModule as view } from "../view.js";
import { GuideContent } from "./guide.model.js";
import type { Guide, Section } from "./guide.model.js";

const defaultContent = {
  id: "default",
  type: "section",
  title: "Título genérico",
  list: [
    {
      id: "defaultContent",
      type: "guideText",
      title: "Conteudo genérico",
      text: "Texto genérico de exemplo para testar a exibição do conteúdo que falhou em carregar.",
    },
  ],
};

type Keywords = Record<string, string>;

export const GuideModule = {
  partial: "src/modules/guide/guide.html",
  content: [defaultContent] as Section[],
  selected: defaultContent as Section,
  keywords: {} as Keywords,

  async init(): Promise<void> {
    // Fluxo: 1) carrega o partial em #content  2) preenche os campos data-field
    const target = await view.renderPartialPage(this.partial);
    const load = await GuideContent.init();
    if (load) {
      this.content = load;
      this.setupKeywords();
    }
    const tabs = document.getElementById("tabs");
    if (tabs) {
      this.content.forEach((section) => {
        const tab = document.createElement("button");
        tab.className = "tab-btn";
        tab.textContent = section.title;
        tabs.appendChild(tab);
        tab.addEventListener("click", () => {
          view.activateBtn(tabs, tab);
          this.selected = section;
          this.fillGuide();
        });
      });
    }

    // view.fillContent(target, section);
  },

  fillGuide() {
    const guideBox = document.getElementById("guide-box");
    guideBox?.replaceChildren();

    this.selected.list.forEach((guide) => {
      const title = document.createElement("h2");
      title.textContent = guide.title;

      //const text = document.createElement("p");
      const text = this.gerarTooltips(guide.text, this.keywords)
      //text.textContent = this.cleanupTooltip(guide.text);

      const topic = document.createElement("div");
      topic.className = "topic";

      topic.appendChild(title);
      topic.appendChild(text);
      guideBox?.appendChild(topic);
    });
  },
  setupKeywords() {
    const lists = this.content.flatMap((section) => section.list);
    this.keywords = Object.fromEntries(
      lists.map((guide) => [guide.id, guide.text]),
    );
  },

  cleanupTooltip(raw: string): string {
    const TooltipMarkup = /\[\[\s*"?([^"\]|]+?)"?\s*\:\s*"?([^\]]+?)"?\s*\]\]/g;
    return raw.replace(
      TooltipMarkup,
      (_completo, _id: string, displayText: string) => displayText.trim(),
    );
  },

  createTooltip(displayText: string, tipText: string): HTMLSpanElement {
  const span = document.createElement("span");
  span.className = "tooltip";
  span.tabIndex = 0;
  span.dataset.tip = this.cleanupTooltip(tipText); // dica tratada
  span.textContent = displayText;
  return span;
},

gerarTooltips(texto: string, keywords: Keywords): DocumentFragment {
  const TooltipMarkup = /\[\[\s*"?([^"\]|]+?)"?\s*\:\s*"?([^\]]+?)"?\s*\]\]/g;
  const frag = document.createDocumentFragment();
  let ultimo = 0;

  for (const m of texto.matchAll(TooltipMarkup)) {
    const [completo, idBruto, ancoraBruta] = m;
    const inicio = m.index ?? 0;
    if (idBruto === undefined || ancoraBruta === undefined) continue;

    const id = idBruto.trim();
    const ancora = ancoraBruta.trim();

    frag.append(texto.slice(ultimo, inicio));

    const dica = Object.hasOwn(keywords, id) ? keywords[id] : undefined;
    frag.append(dica !== undefined ? this.createTooltip(ancora, dica) : ancora);

    ultimo = inicio + completo.length;
  }

  frag.append(texto.slice(ultimo));
  return frag;
}
};
