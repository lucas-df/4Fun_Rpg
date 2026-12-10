import { ViewModule as view } from "../view.js";
import { Compendium } from "../compendium/compendium.js";
import type {
  Info,
  List,
  Reference,
  Keywords,
  Section,
} from "../compendium/compendium.js";

const defaultContent: Section = {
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

export interface PageConfig {
  partial: string;
  getSections: () => Section[];
  /** Chamado após cada renderização de seção (ex.: botões do carrinho). */
  onRender?: (
    box: HTMLElement,
    list: ReturnType<SectionPage["flatList"]>,
  ) => void;
  /** Chamado ao final do init. */
  onInit?: () => void;
}

export class SectionPage {
  content: Section[] = [defaultContent];
  selected: Section = defaultContent;
  keywords: Keywords = {};

  constructor(private cfg: PageConfig) {}

  async init(): Promise<void> {
    await view.renderPartialPage(this.cfg.partial);
    const sections = this.cfg.getSections();
    this.content = sections.length ? sections : [defaultContent];
    this.keywords = Compendium.keywords;

    const tabs = document.getElementById("tabs");
    if (tabs) {
      this.content.forEach((section, index) => {
        const tab = document.createElement("button");
        tab.className = "tab-btn";
        tab.textContent = section.title;
        tab.addEventListener("click", () => this.selectSection(index));
        tabs.appendChild(tab);
      });
    }

    view.setupSectionNav((d) =>
      this.selectSection(this.content.indexOf(this.selected) + d),
    );
    this.selectSection(0);
    this.cfg.onInit?.();
  }

  selectSection(index: number) {
    const section = this.content[index];
    const tabs = document.getElementById("tabs");
    if (!section || !tabs) return;
    this.selected = section;
    view.selectTab(tabs, index);
    this.fill();
    view.updateSectionNav(index, this.content.length);
  }

  flatList(): (Info & { subTitle?: string; subText?: string })[] {
    const toInfo = (e: Info | Reference | List) =>
      e.type === "list" ? Compendium.toGuideTable(e) : Compendium.resolve(e);
    return this.selected.list.flatMap((e) => {
      if (e.type !== "subSection") return [toInfo(e)];
      return e.list.map((i) => ({
        ...toInfo(i),
        subTitle: e.title,
        ...(e.text ? { subText: e.text } : {}),
      }));
    });
  }

  fill() {
    const box = document.getElementById("guide-box");
    const toc = document.getElementById("toc");
    if (!box || !toc) return;

    const list = this.flatList();
    let lastSub: string | undefined;

    view.renderTopics(
      box,
      toc,
      list.map((info) => {
        const isNewSub = info.subTitle !== lastSub;
        lastSub = info.subTitle;
        return {
          id: info.id,
          title: Compendium.getTitle(info),
          ...(info.subTitle ? { subTitle: info.subTitle } : {}),
          ...(isNewSub && info.subText
            ? { subText: view.parseText(info.subText, this.keywords) }
            : {}),
          body:
            info.type === "guideTable"
              ? view.renderTable(info.headers, info.content, this.keywords)
              : view.parseText(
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

    this.cfg.onRender?.(box, list);
  }
}
