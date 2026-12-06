import { ViewModule as view } from "../view.js";
import { Compendium } from "../compendium/compendium.js";
import type { Info, Keywords, Section } from "../compendium/compendium.js";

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
    this.content = Compendium.guideSections.length
      ? Compendium.guideSections
      : this.content;
    this.keywords = Compendium.keywords;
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

  selectSection(index: number) {
    const section = this.content[index];
    const tabs = document.getElementById("tabs");
    if (!section || !tabs) return;

    this.selected = section;
    view.selectTab(tabs, index);
    this.fillGuide();
    view.updateSectionNav(index, this.content.length);
  },
  /** Lista plana de Info da seção atual, com o título da subSection de origem. */
  flatList(): (Info & { subTitle?: string; subText?: string })[] {
    return this.selected.list.flatMap((e) =>
      e.type === "subSection"
        ? e.list.map((i) => ({
            ...i,
            subTitle: e.title,
            ...(e.text ? { subText: e.text } : {}),
          }))
        : [e],
    );
  },

  fillGuide() {
    const box = document.getElementById("guide-box");
    const toc = document.getElementById("toc");
    if (!box || !toc) return;

    let lastSub: string | undefined;

    view.renderTopics(
      box,
      toc,
      this.flatList().map((info) => {
        const isNewSub = info.subTitle !== lastSub;
        lastSub = info.subTitle;

        return {
          id: info.id,
          title: Compendium.getTitle(info),
          ...(info.subTitle ? { subTitle: info.subTitle } : {}),
          ...(isNewSub && info.subText
            ? { subText: view.parseText(info.subText, this.keywords) }
            : {}),
          body: view.parseText(
            Compendium.getFullDescription(info),
            this.keywords,
          ),
          ...(info.type === "guideText" && info.img
            ? {
                img: {
                  src: `${import.meta.env.BASE_URL}assets/images/${info.img}`,
                  alt: info.title,
                },
              }
            : {}),
        };
      }),
    );
  },
};
