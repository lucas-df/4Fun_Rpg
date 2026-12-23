import { SectionPage } from "../pageBuilder/pageBuilder.js";
import { Compendium } from "../compendium/compendium.js";
import type {
  Character,
  Reference,
  Section,
  List,
} from "../compendium/compendium.js";
import { ViewModule as view, ICONS } from "../view.js";
export const GuideModule = new SectionPage({
  partial: `${import.meta.env.BASE_URL}guide.html`,
  getSections: () => Compendium.guideSections,
});

export const SkillsModule = new SectionPage({
  partial: `${import.meta.env.BASE_URL}skills.html`,
  getSections: () => Compendium.skillSections,
});

export const ArcaneModule = new SectionPage({
  partial: `${import.meta.env.BASE_URL}arcane.html`,
  getSections: () => Compendium.arcaneSections,
});

export const EnemyModule = new SectionPage({
  partial: `${import.meta.env.BASE_URL}enemy.html`,
  getSections: () => Compendium.enemySections,
  onRender: (box, list) => {
    // usa o índice, pois há ids de inimigos repetidos
    box.querySelectorAll<HTMLElement>(".topic").forEach((div, i) => {
      const info = list[i];
      if (info?.type !== "enemy") return;

      const block = (text: string) => {
        const el = document.createElement("div");
        el.append(view.parseText(text, Compendium.keywords));
        return el;
      };

      const stats = view.renderTable(
        ["[[attackValue:Ataque]]", "[[defenseValue:Defesa]]"],
        [[info.attack, info.defense].map(String)],
        Compendium.keywords,
      );
      stats.classList.add("enemy-stats");

      // reaproveita o texto das habilidades (inclui as opções de escolha)
      const rows = (
        Compendium.getFullDescription(info).split("**Habilidades:** \n")[1] ??
        ""
      )
        .split(/\n\s*(?=\*\*[^*\n]+:\*\*)/)
        .flatMap((s) => {
          const m = s.match(/^\s*\*\*(.+?):\*\*([\s\S]*)$/);
          return m ? [[m[1]!, m[2]!.trim()]] : [];
        });
      const skills = view.renderTable(
        ["Habilidade", "Efeito"],
        rows,
        Compendium.keywords,
      );
      skills.classList.add("enemy-skills");

      skills.tBodies[0]?.querySelectorAll("tr").forEach((tr, i) => {
        const [text, range, options] = rows[i]![1]!.split(
          /\s*\*Escolha (.+?):\*\n/,
        );
        if (!options) return;

        const table = view.renderTable(
          [`Escolha ${range}:`],
          options
            .split("▪")
            .map((o) => [o.trim()])
            .filter(([o]) => o),
          Compendium.keywords,
        );
        table.classList.add("enemy-options");
        tr.cells[1]!.replaceChildren(
          view.parseText(text!, Compendium.keywords),
          table,
        );
      });

      const header = document.createElement("div");
      header.className = "enemy-header";
      const title = div.querySelector("h2")!;
      const rank = document.createElement("small");
      rank.className = "enemy-rank";
      rank.textContent = {
        trap: "Perigo",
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
    });
  },
});

const ref = (r: Reference): Reference => ({ ...r, type: "reference" });

const toSection = (c: Character): Section => {
  const fn = Compendium.resolve(ref(c.function));
  const fnTitle = fn.type === "function" ? fn.title : c.function.id;

  return {
    id: `character-${c.id}-info`,
    type: "section",
    title: c.name,
    list: [
      {
        id: `character-${c.id}-${c.function.id}-info`,
        type: "guideTable",
        title: `${c.name} · ${fnTitle}`,
        headers: [
          "[[agility:Agilidade]]",
          "[[resistance:Resistência]]",
          "[[wit:Astúcia]]",
          "[[spirit:Espírito]]",
        ],
        content: [[c.agility, c.resistance, c.wit, c.spirit].map(String)],
      },
      {
        id: "charSpecies",
        type: "list",
        title: "Espécie",
        headers: [],
        render: ["title", "skillName", "selectionName"],
        list: [ref(c.species)],
      },
      {
        id: "charFunction",
        type: "list",
        title: "Função",
        headers: [],
        render: ["title", "skillName"],
        list: [ref(c.function)],
      },
      {
        id: "charSkills",
        type: "list",
        title: "Habilidades",
        headers: ["Habilidade", "Tags"],
        render: ["skillName", "tags", "selectionName"],
        list: c.skills.map(ref),
      },
      {
        id: "charItems",
        type: "list",
        title: "Itens",
        headers: ["Item", "Qtd."],
        render: ["name", "quantity"],
        list: c.items.map((item) => {
          const entry = {
            ...Compendium.resolve(ref(item)),
            quantity: item.quantity ?? 1,
          };
          return entry;
        }),
      },
    ],
  };
};

/** Janela colapsável com as habilidades básicas, no lugar do TOC. */
const basicSkillsPanel = (toc: HTMLElement) => {
  const sec = Compendium.skillSections.find((s) => s.id === "basicSkills");
  if (!sec) return;
  const list: List = {
    id: "basicSkillsPanel",
    type: "list",
    title: "Habilidades Básicas",
    headers: ["Habilidade", "Tags"],
    render: ["skillName", "tags"],
    list: Compendium.flatten(sec.list).map((i) => ({
      id: i.id,
      type: "reference" as const,
    })),
  };

  const t = Compendium.toGuideTable(list);
  const table = view.renderTable(t.headers, t.content, Compendium.keywords);

  const full = document.createElement("div");
  full.hidden = true;
  for (const entry of list.list) {
    const info = Compendium.resolve(entry);
    const topic = document.createElement("div");
    topic.className = "topic";
    const title = document.createElement("h2");
    title.textContent = Compendium.getTitle(info);
    topic.append(
      title,
      view.parseText(Compendium.getFullDescription(info), Compendium.keywords),
    );
    full.append(topic);
  }

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "add-btn";
  btn.innerHTML = ICONS["⤢"]!;
  btn.setAttribute("aria-label", "Expandir habilidades básicas");
  btn.addEventListener("click", () => {
    full.hidden = !full.hidden;
    table.hidden = !full.hidden;
  });

  const title = document.createElement("h2");
  title.textContent = list.title;
  title.classList.add("has-add");
  title.append(btn);

  const wrap = document.createElement("div");
  wrap.className = "topic";
  wrap.append(title, table, full);

  toc.classList.add("side-panel");
  toc.replaceChildren(wrap);
};
/** Adiciona às tabelas um botão que alterna para a descrição completa. */
const addExpand = (box: HTMLElement, section: Section) => {
  const row = document.createElement("div");
  row.className = "table-row";
  for (const list of section.list) {
    if (Array.isArray(list) || list.type !== "list") continue;
    if (list.type !== "list") continue;
    const div = box.querySelector<HTMLElement>(`#${list.id}`);
    const table = div?.querySelector("table");
    const h2 = div?.querySelector("h2");
    if (!div || !table || !h2) continue;

    const full = document.createElement("div");
    full.hidden = true;
    for (const entry of list.list) {
      const info = Compendium.resolve(entry);
      const topic = document.createElement("div");
      topic.className = "topic";
      const title = document.createElement("h2");
      title.textContent = Compendium.getTitle(info);
      topic.append(
        title,
        view.parseText(
          Compendium.getFullDescription(info),
          Compendium.keywords,
        ),
      );
      full.append(topic);
    }

    const btn = document.createElement("button");
    btn.className = "add-btn";
    btn.innerHTML = ICONS["⤢"]!;
    btn.setAttribute("aria-label", `Expandir ${list.title}`);
    btn.addEventListener("click", () => {
      full.hidden = !full.hidden;
      table.hidden = !full.hidden;
      div.classList.toggle("expanded", !full.hidden);
    });

    h2.classList.add("has-add");
    h2.append(btn);
    div.append(full);
    if (!row.isConnected) div.before(row);
    row.append(div);
  }
};

export const CharacterModule: SectionPage = new SectionPage({
  partial: `${import.meta.env.BASE_URL}characters.html`,
  getSections: () => Compendium.characters.map(toSection),
  onRender: (box) => {
    box.classList.add("characters");
    addExpand(box, CharacterModule.selected);

    const toc = document.getElementById("toc");
    if (toc) basicSkillsPanel(toc);

    const c = Compendium.characters.find(
      (x) => `character-${x.id}-info` === CharacterModule.selected.id,
    );
    if (!c || !Compendium.loadSaved().some((s) => s.id === c.id)) return;

    const del = document.createElement("button");
    del.type = "button";
    del.className = "add-btn";
    del.textContent = "Apagar personagem";
    del.addEventListener("click", () => {
      Compendium.deleteCharacter(c.id);
      CharacterModule.init();
    });
    box.append(del);
  },
});
