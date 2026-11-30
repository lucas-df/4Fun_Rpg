import { ViewModule as view } from "../view.js";
import { GuideContent } from "./guide.model.js";
import type { Keywords, Section } from "./guide.model.js";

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

export const GuideModule = {
  partial: `${import.meta.env.BASE_URL}guide.html`,
  content: [defaultContent] as Section[],
  selected: defaultContent as Section,
  keywords: {} as Keywords,

  async init(): Promise<void> {
    // Fluxo: 1) carrega o partial em #content  2) preenche os campos data-field
    const target = await view.renderPartialPage(this.partial);
    const load = await GuideContent.init();
    if (load) {
      this.content = load;
      this.keywords = GuideContent.setupKeywords();
    }
    const tabs = document.getElementById("tabs");
    if (tabs) {
      this.content.forEach((section, index) => {
        const tab = document.createElement("button");
        tab.className = "tab-btn";
        tab.textContent = section.title;
        tabs.appendChild(tab);

        tab.addEventListener("click", () => this.selectSection(index));
      });
    }

    const step = (d: number) =>
      this.selectSection(this.content.indexOf(this.selected) + d);
    document
      .getElementById("prev-section")
      ?.addEventListener("click", () => step(-1));
    document
      .getElementById("next-section")
      ?.addEventListener("click", () => step(1));
    this.updateSectionNav();

    this.selectSection(0);
  },

  fillGuide() {
    const guideBox = document.getElementById("guide-box");
    guideBox?.scrollIntoView({ block: "start" });
    guideBox?.replaceChildren();

    const toc = document.getElementById("toc");
    toc?.replaceChildren();

    this.selected.list.forEach((info) => {
      const title = document.createElement("h2");
      title.textContent = GuideContent.getTitle(info);

      const text = this.addSimpleTooltips(
        GuideContent.getFullDescription(info),
        this.keywords,
      );

      const topic = document.createElement("div");
      topic.className = "topic";

      topic.appendChild(title);

      if (info.type === "guideText" && info.img) {
        const img = document.createElement("img");
        img.src =
          img.src = `${import.meta.env.BASE_URL}assets/images/${info.img}`;
        img.alt = info.title;
        img.className = "topic-img";
        topic.appendChild(img);
        console.log(info.img);
      }

      topic.appendChild(text);
      guideBox?.appendChild(topic);

      topic.id = info.id;
      const link = document.createElement("a");
      link.href = `#${info.id}`;
      link.textContent = title.textContent;
      toc?.appendChild(link);
    });
  },

  selectSection(index: number) {
    const section = this.content[index];
    const tabs = document.getElementById("tabs");
    const btn = tabs?.querySelectorAll<HTMLButtonElement>("button")[index];
    if (!section || !tabs || !btn) return;

    view.activateBtn(tabs, btn);
    btn.scrollIntoView({ inline: "center", block: "nearest" });
    this.selected = section;
    this.fillGuide();
    this.updateSectionNav();
  },

  updateSectionNav() {
    const i = this.content.indexOf(this.selected);
    const prev = document.getElementById(
      "prev-section",
    ) as HTMLButtonElement | null;
    const next = document.getElementById(
      "next-section",
    ) as HTMLButtonElement | null;
    if (prev) prev.disabled = i <= 0;
    if (next) next.disabled = i >= this.content.length - 1;
  },

  /**
   * Retorna texto limpo sem marcação de dicas flutuantes
   * @param raw
   * @returns
   */
  cleanupTooltip(raw: string): string {
    const TooltipMarkup = /\[\[\s*"?([^"\]|]+?)"?\s*\:\s*"?([^\]]+?)"?\s*\]\]/g;
    return raw.replace(
      TooltipMarkup,
      (_completo, _id: string, displayText: string) => displayText.trim(),
    );
  },
  /**
   * Cria um objeto HTML span de Dica flutuante
   * @param displayText Texto sublinhado linkado ao tooltip.
   * @param tipText Texto da dica
   * @returns
   */
  createTooltip(
    displayText: string,
    text: string,
    color?: string,
  ): HTMLSpanElement {
    const span = document.createElement("span");
    span.className = "tooltip";
    span.tabIndex = 0;
    span.dataset.tip = this.cleanupTooltip(text); // dica tratada
    if (color && CSS.supports("color", color)) {
      span.style.setProperty("--tip-clr", color); // só neste span
    }
    span.textContent = displayText;
    return span;
  },

  /**
   * Recebe texto bruto e uma lista de termos e dicas. Retorna um fragmento HTML com texto e dicas flutuantes simples (apenas texto).
   * @param text
   * @param keywords
   * @returns
   */
  addSimpleTooltips(text: string, keywords: Keywords): DocumentFragment {
    const TooltipMarkup = /\[\[\s*"?([^"\]|]+?)"?\s*\:\s*"?([^\]]+?)"?\s*\]\]/g;
    const frag = document.createDocumentFragment();
    let last = 0;

    for (const m of text.matchAll(TooltipMarkup)) {
      const [full, idRaw, rawText] = m;
      const start = m.index ?? 0;
      if (idRaw === undefined || rawText === undefined) continue;

      const id = idRaw.trim();
      const displayText = rawText.trim();

      frag.append(text.slice(last, start));

      const tip = Object.hasOwn(keywords, id) ? keywords[id] : undefined;
      frag.append(
        tip !== undefined
          ? this.createTooltip(displayText, tip.text, tip.color)
          : displayText,
      );

      last = start + full.length;
    }

    frag.append(text.slice(last));
    return frag;
  },
};
