import { ViewModule as view } from "../view.js";
import { Compendium, applyTags } from "../compendium/compendium.js";
import type {
  Info,
  List,
  Reference,
  Keywords,
  Section,
  Form,
} from "../compendium/compendium.js";

const defaultContent: Section = {
  id: "default",
  type: "section",
  name: "Título genérico",
  list: [
    {
      id: "defaultContent",
      type: "guideText",
      name: "Conteudo genérico",
      text: "Texto genérico de exemplo para testar a exibição do conteúdo que falhou em carregar.",
    },
  ],
};

export const enemyCard = (
  div: HTMLElement,
  info: Extract<Info, { type: "enemy" }>,
) => {
  const parse = (text: string) => view.parseText(text, Compendium.keywords);
  const block = (text: string) => {
    const el = document.createElement("div");
    el.append(parse(text));
    return el;
  };

  const stats = view.renderTable(
    ["[[attackValue:Ataque]]", "[[defenseValue:Defesa]]"],
    [[info.attack, info.defense].map(String)],
    Compendium.keywords,
  );
  stats.classList.add("enemy-stats");

  const enemySkills = info.skills
    .map((r) => Compendium.resolve(r, info))
    .flatMap((s) => (s.type === "skill" ? [s] : []));

  const skills = view.renderTable(
    ["Habilidade", "Efeito"],
    enemySkills.map((s) => [
      s.skillName ?? "",
      applyTags(s.effects, s.tags).join("\n"),
    ]),
    Compendium.keywords,
  );
  skills.classList.add("enemy-skills");

  skills.tBodies[0]?.querySelectorAll("tr").forEach((tr, i) => {
    const t = Compendium.optionsTableOf(enemySkills[i]!, info);
    if (!t) return;
    const table = view.renderTable(t.headers, t.content, Compendium.keywords);
    table.classList.add("enemy-options");
    tr.cells[1]!.append(table);
  });

  const header = document.createElement("div");
  header.className = "enemy-header";
  const title = div.querySelector("h2")!;
  const rank = document.createElement("small");
  rank.className = "enemy-rank";
  rank.textContent = {
    hazard: "Perigo",
    lackey: "Lacaio",
    rival: "Rival",
    boss: "Chefe",
    colossus: "Colosso",
  }[info.rank];

  title.append(rank);
  header.append(title, stats);

  const strategy = block(`**Estratégia:** ${info.strat}`);
  strategy.className = "enemy-strategy";

  div.classList.add("enemy-card", info.rank);
  div.replaceChildren(header, block(`*${info.flavor}*`), skills, strategy);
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
  /** Cria o campo de preenchimento para um item do tipo "form". */
  renderForm?: (form: Form) => Node;
}

/** Aba extra, após as seções: exibe um conteúdo próprio no lugar do guide-box. */
export interface ExtraTab {
  title: string;
  render: (box: HTMLElement) => void;
}

export interface PageConfig {
  // ...campos existentes
  extraTabs?: () => ExtraTab[];
}

export class SectionPage {
  content: Section[] = [defaultContent];
  selected: Section = defaultContent;
  keywords: Keywords = {};

  constructor(private cfg: PageConfig) {}

  extras: ExtraTab[] = [];
  index = 0;

  async init(): Promise<void> {
    await view.renderPartialPage(this.cfg.partial);
    const sections = this.cfg.getSections();
    this.content = sections.length ? sections : [defaultContent];
    this.extras = this.cfg.extraTabs?.() ?? [];
    this.keywords = Compendium.keywords;

    const tabs = document.getElementById("tabs");
    if (tabs) {
      const titles = [
        ...this.content.map((s) => s.name),
        ...this.extras.map((e) => e.title),
      ];
      titles.forEach((title, index) => {
        const tab = document.createElement("button");
        tab.className = "tab-btn";
        tab.textContent = title;
        tab.addEventListener("click", () => this.selectSection(index));
        tabs.appendChild(tab);
      });
    }

    view.setupSectionNav((d) => this.selectSection(this.index + d));
    const total = this.content.length + this.extras.length;
    const saved = Number(localStorage.getItem(`section:${this.cfg.partial}`));
    this.selectSection(Number.isInteger(saved) && saved < total ? saved : 0);
    this.cfg.onInit?.();
  }

  private topicBody(info: Info): Node {
    const body = view.parseText(
      Compendium.getFullDescription(info),
      this.keywords,
    );
    const t = Compendium.optionsTableOf(info);
    if (t) body.append(view.renderTable(t.headers, t.content, this.keywords));
    return body;
  }

  selectSection(index: number) {
    const tabs = document.getElementById("tabs");
    const box = document.getElementById("guide-box");
    const toc = document.getElementById("toc");
    const extraBox = document.getElementById("extra-box");
    const total = this.content.length + this.extras.length;
    if (!tabs || !box || !toc || index < 0 || index >= total) return;

    this.index = index;
    localStorage.setItem(`section:${this.cfg.partial}`, String(index));
    view.selectTab(tabs, index);

    const extra = this.extras[index - this.content.length];
    box.hidden = toc.hidden = !!extra;
    toc.classList.remove("area-info");
    if (extraBox) extraBox.hidden = !extra;

    if (extra && extraBox) {
      extra.render(extraBox);
    } else {
      this.selected = this.content[index]!;
      this.fill();
    }
    view.updateSectionNav(index, total);
  }

  flatList(): (Info & { subTitle?: string; subText?: string; row?: string })[] {
    const toInfo = (e: Info | Reference | List) =>
      e.type === "list" ? Compendium.toGuideTable(e) : Compendium.resolve(e);
    const shown = (e: { type: string }) =>
      !(e.type === "list" && (e as List).hidden);
    return this.selected.list.flatMap((e) => {
      if (Array.isArray(e)) return e.map((f) => ({ ...f, row: e[0]!.id }));
      if (!shown(e)) return [];
      if (e.type !== "subSection") return [toInfo(e)];
      return e.list.filter(shown).map((i) => ({
        ...toInfo(i),
        subTitle: e.name,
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

    const mapped = list.map((info) => {
      const isNewSub = info.subTitle !== lastSub;
      lastSub = info.subTitle;
      return {
        id: info.id,
        ...(info.type === "guideTable" ? { mark: "[] " } : {}),
        title:
          info.type === "arcane"
            ? [info.skillName, info.icon ?? ""].join(" ")
            : Compendium.getTitle(info),
        ...(info.subTitle ? { subTitle: info.subTitle } : {}),
        ...(isNewSub && info.subText
          ? { subText: view.parseText(info.subText, this.keywords) }
          : {}),
        body:
          info.type === "form"
            ? this.formCell(info)
            : info.type === "guideTable"
              ? this.tableBody(info)
              : this.topicBody(info),
        ...((info.type === "guideText" || info.type === "function") && info.img
          ? {
              img: {
                src: `${import.meta.env.BASE_URL}assets/images/${info.img}`,
                alt: info.name,
              },
            }
          : {}),
      };
    });

    // Junta os forms de um mesmo grupo (row) em um único tópico, sem título.
    const topics = mapped.reduce<typeof mapped>((acc, t, i) => {
      const row = list[i]?.row;
      if (!row) return [...acc, t];
      const prev = acc.at(-1);
      if (prev?.id === row) {
        (prev.body as HTMLElement).append(...t.body.childNodes);
        return acc;
      }
      return [...acc, { ...t, id: row, title: "" }];
    }, []);

    view.renderTopics(box, toc, topics);
    let row: HTMLElement | null = null;
    for (const info of list) {
      const div = box.querySelector<HTMLElement>(`#${info.id}`);
      if (!div) continue;
      if (info.type !== "guideTable" || !info.inline) {
        row = null;
        continue;
      }
      if (row?.parentElement !== div.parentElement) {
        row = document.createElement("div");
        row.className = "side-row";
        div.before(row);
      }
      row!.append(div);
    }
    box.querySelectorAll<HTMLElement>(".topic").forEach((div, i) => {
      const info = list[i];
      if (info?.type === "enemy") enemyCard(div, info);
    });
    this.cfg.onRender?.(box, list);
  }

  private tableBody(info: Extract<Info, { type: "guideTable" }>): Node {
    const body = document.createDocumentFragment();
    if (info.text) {
      const p = document.createElement("div");
      p.append(view.parseText(info.text, this.keywords));
      body.append(p);
    }
    body.append(view.renderTable(info.headers, info.content, this.keywords));
    return body;
  }
  /** Campo do form; se estiver em grupo, vira uma célula com rótulo dentro da linha. */
  private formCell(info: Form & { row?: string }): Node {
    const field =
      this.cfg.renderForm?.(info) ?? document.createDocumentFragment();
    if (!info.row) return field;
    const row = document.createElement("div");
    row.className = "form-row";
    const label = document.createElement("label");
    const span = document.createElement("span");
    span.textContent = info.name;
    label.append(span, field);
    row.appendChild(label);
    return row;
  }
}
