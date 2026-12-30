import { SectionPage, enemyCard } from "../pageBuilder/pageBuilder.js";
import {
  toSection,
  addExpand,
  addStatus,
  basicEntries,
  playerHeader,
} from "../guide/guide.js";
import type { Character, List, Reference } from "../compendium/compendium.js";
import { Compendium, applyTags } from "../compendium/compendium.js";
import type { Section } from "../compendium/compendium.js";
import { ViewModule as view, ICONS } from "../view.js";

export type Combatant = {
  type: "player" | "enemy";
  sourceId: string;
  name: string;
  group: string; // "0" ou "1"
  line: string; // "front" ou "back"
  order: number;
  tie?: number; // posição no desempate (0 age primeiro)
  life?: boolean; // só para inimigos; players usam o personagem
  conditions?: string[];
  reactionUsed?: boolean;
};

export const combatants: Combatant[] = [];

const groups: [string, string][] = [
  ["0", "Grupo 1"],
  ["1", "Grupo 2"],
];

const section: Section = {
  id: "combatSetup",
  type: "section",
  name: "Montar Combate",
  list: [],
};

const ignored = /^(sobre|habilidades)/i;

// Sections e subSections de inimigos
const enemyContainers = () =>
  Compendium.enemySections
    .filter((s) => !ignored.test(s.name))
    .flatMap((s) => [
      { id: s.id, name: s.name, list: s.list },
      ...s.list.flatMap((e) =>
        !Array.isArray(e) && e.type === "subSection" && !ignored.test(e.name)
          ? [{ id: e.id, name: `- ${e.name}`, list: e.list }]
          : [],
      ),
    ]);

const creatures = (type: string, container: string) => {
  const players = Compendium.characters
    .filter(
      (c) =>
        !combatants.some(
          (x) => x.type === "player" && x.sourceId === String(c.id),
        ),
    )
    .map((c) => ({
      type: "player" as const,
      sourceId: String(c.id),
      name: c.name,
      order: 1,
    }));

  const source =
    enemyContainers().find((c) => c.id === container)?.list ??
    Compendium.enemySections.flatMap((s) => s.list);

  const enemies = Compendium.flatten(source).flatMap((e) =>
    e.type === "enemy"
      ? [
          {
            type: "enemy" as const,
            sourceId: e.id,
            name: e.name,
            order: e.rank === "hazard" ? 0 : 1,
          },
        ]
      : [],
  );

  if (type === "player") return players;
  if (type === "enemy") return enemies;
  return [...players, ...enemies];
};

const select = (items: [string, string][], value = items[0]?.[0] ?? "") => {
  const el = document.createElement("select");
  items.forEach(([v, label]) => el.add(new Option(label, v)));
  el.value = value;
  return el;
};

const numberInput = (value: number) => {
  const el = document.createElement("input");
  el.type = "number";
  el.value = String(value);
  return el;
};

const field = (text: string, el: HTMLElement) => {
  const label = document.createElement("label");
  label.append(text, el);
  return label;
};

const button = (html: string, onClick: () => void) => {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "add-btn";
  btn.innerHTML = html;
  btn.addEventListener("click", onClick);
  return btn;
};

const d6 = () => Math.floor(Math.random() * 6) + 1;

const createLog = () => {
  const p = document.createElement("p");
  p.className = "roll-log";
  p.style.whiteSpace = "pre-wrap";
  return p;
};

const orderLog = createLog();
const diceLog = createLog();

const ranks = ["hazard", "lackey", "rival", "boss", "colossus"];

const rankValue = (c: Combatant) => {
  if (c.type !== "enemy") return 0;
  const e = Compendium.resolve({ id: c.sourceId, type: "reference" });
  return e.type === "enemy" ? ranks.indexOf(e.rank) : 0;
};

// Maior ordem, inimigos antes de players, maior rank, cópias em ordem decrescente e desempate
const byTurn = (a: Combatant, b: Combatant) =>
  b.order - a.order ||
  Number(a.type === "player") - Number(b.type === "player") ||
  rankValue(b) - rankValue(a) ||
  (a.type === "enemy"
    ? a.sourceId.localeCompare(b.sourceId) || numberOf(b) - numberOf(a)
    : 0) ||
  (a.tie ?? 0) - (b.tie ?? 0);

const breakTies = (lines: string[]) => {
  const players = combatants.filter((c) => c.type === "player");
  players.forEach((c) => delete c.tie);

  new Set(players.map((c) => c.order)).forEach((order) => {
    const pool = players.filter((c) => c.order === order);
    if (pool.length < 2) return;
    lines.push(`Desempate na ordem ${order}`);

    for (let position = 0; pool.length; position++) {
      let winner = pool[0]!;
      for (const rival of pool.slice(1)) {
        const die = d6();
        const next = die % 2 === 0 ? winner : rival;
        lines.push(
          `🎲 ${winner.name} (par) x ${rival.name} (ímpar): ${die} → ${next.name}`,
        );
        winner = next;
      }
      winner.tie = position;
      pool.splice(pool.indexOf(winner), 1);
    }
  });
};

const rollOrder = () => {
  const enemyDie = d6(); // único para todos os inimigos
  const lines = ["Ordem de turno"];
  if (combatants.some((c) => c.type === "enemy"))
    lines.push(`🎲 Inimigos d6: ${enemyDie}`);

  combatants.forEach((c) => {
    if (c.type === "player") {
      c.order = d6();
      lines.push(`🎲 ${c.name} d6: ${c.order}`);
      return;
    }
    const e = Compendium.resolve({ id: c.sourceId, type: "reference" });
    if (e.type !== "enemy") return;
    if (e.rank === "lackey") c.order = enemyDie;
    else if (e.rank === "rival") c.order = e.diff;
    else if (e.rank === "boss" || e.rank === "colossus")
      c.order = enemyDie + e.diff;
    lines.push(`${c.name}: ${c.order}`);
  });
  breakTies(lines);
  orderLog.textContent = lines.join("\n");
};

const renderGroup = (group: string, title: string) => {
  let type = "";
  let options: ReturnType<typeof creatures> = [];
  const panel = document.createElement("div");
  const list = document.createElement("div");
  const creature = document.createElement("select");
  const container = select([
    ["", "Todas as seções"],
    ...enemyContainers().map((c): [string, string] => [c.id, c.name]),
  ]);
  const containerField = field("Seção", container);
  // Avisa o renderSetup para redesenhar os dois grupos
  const changed = () =>
    panel.dispatchEvent(new Event("changed", { bubbles: true }));

  const filter = () => {
    const selected = creature.value;
    options = creatures(type, container.value);
    creature.replaceChildren(
      ...options.map((o) => new Option(o.name, o.sourceId)),
    );
    if (options.some((o) => o.sourceId === selected)) creature.value = selected;
  };
  container.addEventListener("change", filter);

  const draw = () => {
    const members = combatants.filter((c) => c.group === group).sort(byTurn);
    const table = view.renderTable(
      ["Ordem", "Criatura", "Linha", ""],
      members.map((c) => ["", c.name, "", ""]),
    );
    table.tBodies[0]?.querySelectorAll("tr").forEach((tr, i) => {
      const c = members[i]!;
      const o = numberInput(c.order);
      o.style.width = "4rem";
      o.addEventListener("change", () => {
        c.order = Number(o.value);
        delete c.tie;
        draw();
      });
      const toggle = document.createElement("input");
      toggle.type = "checkbox";
      toggle.setAttribute("role", "switch");
      toggle.checked = c.line === "front";

      const text = document.createElement("span");
      text.style.width = "3.5rem";
      const update = () =>
        (text.textContent = toggle.checked ? "Frente" : "Fundo");
      update();
      toggle.addEventListener("change", () => {
        c.line = toggle.checked ? "front" : "back";
        update();
      });

      const l = document.createElement("label");
      l.className = "log-switch";
      l.style.position = "static"; // o original é fixo no canto da tela
      l.append(toggle, text);

      tr.cells[0]!.append(o);
      tr.cells[2]!.append(l);
      tr.cells[3]!.append(
        button(ICONS["✕"]!, () => {
          combatants.splice(combatants.indexOf(c), 1);
          changed();
        }),
      );
    });
    list.replaceChildren(table);
    filter();
  };

  const add = button("Adicionar", () => {
    const o = options.find((x) => x.sourceId === creature.value);
    if (!o) return;
    let name = o.name;
    for (let n = 2; combatants.some((c) => c.name === name); n++)
      name = `${o.name} ${n}`;
    combatants.push({ ...o, name, group, line: "front" });
    changed();
  });

  // Colunas fixas e visibility mantêm o espaço reservado
  const form = document.createElement("div");
  form.className = "form-row";
  form.style.cssText = "gap:12px";
  const creatureField = field("Criatura", creature);
  containerField.style.minWidth = creatureField.style.minWidth = "0";
  container.style.width = creature.style.width = "100%";
  form.append(containerField, creatureField, add);

  const typeTabs = document.createElement("div");
  typeTabs.className = "panel-tabs";
  [
    ["player", "Players"],
    ["enemy", "Inimigos"],
  ].forEach(([value, label]) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tab-btn";
    btn.textContent = label!;
    btn.addEventListener("click", () => {
      type = value!;
      view.activateBtn(typeTabs, btn);
      container.value = "";
      containerField.style.visibility = type === "enemy" ? "" : "hidden";
      form.style.visibility = "";
      filter();
    });
    typeTabs.append(btn);
  });

  const heading = document.createElement("h2");
  heading.textContent = title;
  panel.className = "topic";
  panel.append(heading, typeTabs, form, list);
  panel.addEventListener("redraw", draw);
  draw();
  return panel;
};

const COMBAT_KEY = "combats";

type Combat = {
  section: Section;
  members: Combatant[];
  turn?: number;
  round?: number;
  sub?: number; // posição dentro do grupo atual
};

const loadCombats = (): Combat[] => {
  try {
    return JSON.parse(localStorage.getItem(COMBAT_KEY) ?? "[]");
  } catch {
    return [];
  }
};

const combats = loadCombats();
const saveCombats = () =>
  localStorage.setItem(COMBAT_KEY, JSON.stringify(combats));

// Continua a numeração dos combates salvos, evitando ids repetidos
let combatCount = Math.max(
  0,
  ...combats.map((c) => Number(c.section.id.split("-")[1])),
);

const createCombat = async () => {
  if (!combatants.length) return;
  const n = ++combatCount;
  combats.push({
    section: {
      id: `combat-${n}`,
      type: "section",
      name: `Combate ${n}`,
      list: [],
    },
    members: combatants.map((c) => ({ ...c })), // cópia da montagem
  });
  saveCombats();
  await CombatModule.init();
  CombatModule.selectSection(combats.length); // índice 0 é a montagem
};

const imageOf = (c: Combatant) => {
  if (c.type === "enemy") {
    const e = Compendium.resolve({ id: c.sourceId, type: "reference" });
    return (e.type === "enemy" && e.img) || "placeholders/genericEnemy.svg";
  }
  const player = Compendium.characters.find((p) => String(p.id) === c.sourceId);
  if (!player) return;
  const fn = Compendium.resolve(player.function);
  return fn.type === "function" ? fn.img : undefined;
};

const baseName = (c: Combatant) => c.name.replace(/ \d+$/, "");
const numberOf = (c: Combatant) => Number(c.name.match(/ (\d+)$/)?.[1] ?? 1);

// Inimigos com cópias sempre mostram o número, inclusive o 1
const label = (c: Combatant, members: Combatant[]) =>
  c.type === "enemy" &&
  members.filter((m) => m.sourceId === c.sourceId).length > 1
    ? `${baseName(c)} ${numberOf(c)}`
    : c.name;

const creatureButton = (c: Combatant) => {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "tab-btn";
  btn.style.cssText =
    "width:100%;display:flex;flex-direction:column;align-items:center;gap:4px;text-align:center";
  const top = document.createElement("div");
  top.style.cssText = "display:flex;align-items:center;gap:10px";
  const img = imageOf(c);

  // Com muitas condições, abre novas colunas para a esquerda
  const conditions = document.createElement("span");
  conditions.className = "conditions";
  conditions.style.cssText =
    "display:flex;flex-flow:column wrap-reverse;align-self:flex-start;gap:3px;min-width:10px;max-height:52px";
  top.append(conditions);

  if (img) {
    const el = document.createElement("img");
    el.src = `${import.meta.env.BASE_URL}assets/images/${img}`;
    el.alt = "";
    el.style.cssText = "height:52px;max-width:100%;object-fit:contain";
    if (c.group === "0") el.style.transform = "scaleX(-1)"; // campo esquerdo
    top.append(el);
  }
  const marks = document.createElement("span");
  marks.className = "marks";
  marks.style.cssText = "display:flex;flex-direction:column;gap:3px";
  marks.style.alignSelf = "flex-start"; // alinha com o topo da imagem
  for (let i = 0; i < 3; i++) {
    const mark = document.createElement("span");
    mark.style.cssText =
      "width:10px;height:10px;border:1px solid var(--inactive)";
    marks.append(mark);
  }
  top.append(marks);
  btn.append(top);

  btn.append(c.name);
  btn.dataset.name = c.name;
  return btn;
};

type UseTag = "action" | "reaction";

const hasTag = (entry: List["list"][number], tag: UseTag) => {
  const info = Compendium.resolve(entry);
  return (
    "tags" in info &&
    !!info.tags?.some((t) => (typeof t === "string" ? t : t.tag) === tag)
  );
};

let showAll = false;

const rollTags = {
  rollAgi: "agility",
  rollRes: "resistance",
  rollWit: "wit",
  rollSpi: "spirit",
} as const;

let rollDice = () => {}; // definida pelo renderDiceRoller

/** Efeitos de Ação/Reação e "+"; sem nenhum, todos. */
const shownEffects = (
  info: ReturnType<typeof Compendium.resolve>,
  tag: UseTag,
) => {
  if (!("effects" in info)) return [];
  const tags = info.tags ?? [];
  const all = applyTags(info.effects, tags).map((text, i) => ({ text, i }));
  const relevant = all.filter(
    ({ text, i }) =>
      tags.some(
        (t) =>
          typeof t !== "string" &&
          (t.tag === tag || t.tag === "plus") &&
          [t.applyTo].flat().includes(i),
      ) || new RegExp(`^\\[ \\[\\[(${tag}Tag|plusTag|\\w+:\\+)`).test(text),
  );
  return relevant.length ? relevant : all;
};

const summary = (info: ReturnType<typeof Compendium.resolve>, tag: UseTag) =>
  "effects" in info
    ? shownEffects(info, tag)
        .map((e) => `▪ ${e.text}`)
        .join("\n")
    : Compendium.getFullDescription(info);

/** Atributo da tag de rolagem aplicada a um dos efeitos mostrados. */
const rollAttribute = (
  info: ReturnType<typeof Compendium.resolve>,
  tag: UseTag,
) => {
  if (!("tags" in info)) return;
  const shown = shownEffects(info, tag).map((e) => e.i);
  for (const t of info.tags ?? []) {
    if (typeof t === "string" || !(t.tag in rollTags)) continue;
    if ([t.applyTo].flat().some((i) => i !== undefined && shown.includes(i)))
      return rollTags[t.tag as keyof typeof rollTags];
  }
  return;
};

const addUsable = (
  content: HTMLElement,
  key: string,
  tables: List[],
  tag: UseTag,
  tableRow: HTMLElement | null, // parte escondida pelo "Mostrar tudo"
  parent?: ReturnType<typeof Compendium.resolve>,
  player?: Character,
) => {
  if (!tableRow) return;
  const marked = (flag: string, list: List, id: string) =>
    !!localStorage.getItem(`${flag}:${key}:${list.id}:${id}`);
  const open = new Set<string>(); // botões expandidos

  const chip = (list: List, entry: List["list"][number]) => {
    const info = Compendium.resolve(entry, parent);
    const id = `${list.id}:${entry.id}`;
    const qty = "quantity" in entry ? (entry.quantity ?? 1) : 1;

    const el = document.createElement("div");
    el.className = "tab-btn";
    el.style.cssText = "width:100%;background:var(--primary-soft)";

    const head = document.createElement("button");
    head.type = "button";
    head.style.cssText =
      "display:flex;justify-content:space-between;align-items:center;gap:8px;width:100%;padding:0;background:none;color:inherit;font-weight:600;text-align:left";
    const color = Compendium.getColor(info);
    if (color) head.style.color = color;
    const arrow = document.createElement("span");
    arrow.style.fontSize = "0.7rem";
    head.append(
      `${qty > 1 ? `${qty}x ` : ""}${Compendium.getTitle(info).trim()}`,
      arrow,
    );

    const detail = document.createElement("div");
    detail.style.cssText =
      "margin-top:6px;font-weight:400;font-size:var(--fs-sm);white-space:pre-line";
    detail.append(view.parseText(summary(info, tag), Compendium.keywords));
    detail.hidden = !open.has(id);

    const updateArrow = () => (arrow.textContent = detail.hidden ? "▼" : "▲");
    updateArrow();

    head.addEventListener("click", () => {
      detail.hidden = !detail.hidden;
      updateArrow();
      if (detail.hidden) open.delete(id);
      else open.add(id);
    });
    const top = document.createElement("div");
    top.style.cssText = "display:flex;align-items:center;gap:6px";
    head.style.flex = "1";

    const attribute = rollAttribute(info, tag);
    if (player && attribute) {
      const roll = button("🎲", () => {
        attributeBar
          .querySelector<HTMLButtonElement>(`[data-key="${attribute}"]`)
          ?.click(); // seleciona o atributo
        rollDice();
      });
      roll.setAttribute("aria-label", "Rolar");
      top.append(roll);
    }
    top.append(head);
    el.append(top, detail);

    if (marked("used", list, entry.id)) {
      head.style.color = "inherit";
      el.style.background = "var(--inactive)";
      el.style.color = "var(--inactive-text)";
      el.querySelectorAll<HTMLElement>(".tooltip").forEach(
        (tip) => (tip.style.color = "inherit"),
      );
    }
    return el;
  };

  const field = document.createElement("div");
  field.style.cssText =
    "display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;align-items:start;margin:12px 0";

  const draw = () =>
    field.replaceChildren(
      ...tables.map((list) => {
        const column = document.createElement("div");
        column.style.cssText =
          "display:flex;flex-direction:column;gap:8px;min-width:0";
        const title = document.createElement("strong");
        title.textContent = list.name;
        const isItem = list.id === "charItems";
        column.append(
          title,
          ...list.list
            .filter(
              (e) =>
                hasTag(e, tag) || (isItem && marked("equipped", list, e.id)),
            )
            .map((e) => chip(list, e)),
        );
        return column;
      }),
    );

  const toggle = button("", () => {
    showAll = !showAll;
    update();
  });
  const update = () => {
    tableRow.hidden = !showAll;
    toggle.textContent = showAll ? "Ocultar ▲" : "Mostrar tudo ▼";
  };
  toggle.style.margin = "16px 0 12px";

  // Marcar "Usado" ou "Equipado" atualiza os botões
  content.addEventListener("change", draw);
  draw();
  update();
  tableRow.before(field, toggle);
};

const attributes = [
  ["agility", "Agilidade"],
  ["resistance", "Resistência"],
  ["wit", "Astúcia"],
  ["spirit", "Espírito"],
] as const;

const attributeBar = document.createElement("div");
attributeBar.className = "panel-tabs";
attributeBar.style.cssText = "flex-wrap:wrap;margin:0";
let attributeKey = ""; // "idDoPlayer:atributo"
// Definida pelo renderDiceRoller; devolve false durante uma rolagem
let applyDice: (value: number) => boolean = () => false;

// Só o botão ativo recebe a cor do atributo
const paintAttributes = () =>
  attributeBar.querySelectorAll("button").forEach((btn) => {
    const active = btn.classList.contains("active");
    btn.style.background = active ? (btn.dataset.color ?? "") : "";
    btn.style.color = active ? "#fff" : "";
  });

const setAttributes = (player?: Character) => {
  attributeBar.hidden = !player;
  attributeBar.replaceChildren();
  if (!player) return;

  attributes.forEach(([key, text]) => {
    const id = `${player.id}:${key}`;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.key = key;
    btn.className = id === attributeKey ? "tab-btn active" : "tab-btn";
    btn.style.cssText = "width:auto;height:32px;padding:0 12px";
    btn.dataset.color = Compendium.keywords[key]?.color ?? "";
    btn.textContent = text;
    btn.addEventListener("click", () => {
      if (!applyDice(player[key])) return;
      attributeKey = id;
      view.activateBtn(attributeBar, btn);
      paintAttributes();
    });
    attributeBar.append(btn);
  });
  paintAttributes();
};

const clearAttribute = () => {
  attributeKey = "";
  attributeBar
    .querySelectorAll("button")
    .forEach((b) => b.classList.remove("active"));
  paintAttributes();
};

const showInfo = (
  card: HTMLElement,
  c: Combatant,
  name: string,
  tag: UseTag,
) => {
  card.replaceChildren();
  setAttributes(); // oculto para inimigos

  // Montado fora da página, para o renderTopics não rolar a tela
  const content = document.createElement("div");

  if (c.type === "enemy") {
    const info = Compendium.resolve({ id: c.sourceId, type: "reference" });
    if (info.type !== "enemy") return;
    const div = document.createElement("div");
    div.className = "topic";
    const title = document.createElement("h2");
    title.textContent = name;
    div.append(title);
    content.append(div);
    enemyCard(div, info);
    const enemyTitle = div.querySelector("h2")!;
    addStatus(enemyTitle, c, () => {
      saveCombats();
      card.dispatchEvent(new Event("change")); // atualiza os ícones
    });
    addReaction(enemyTitle.parentElement!, c);
    const basic: List = {
      id: "combatBasic",
      type: "list",
      name: "Habilidades Básicas",
      headers: [],
      render: [],
      list: basicEntries(info),
    };
    addUsable(
      content,
      `enemy:${c.name}`,
      [
        basic,
        { ...basic, id: "enemySkills", name: "Habilidades", list: info.skills },
      ],
      tag,
      div.querySelector<HTMLElement>(".enemy-skills"),
      info,
    );
  } else {
    const player = Compendium.characters.find(
      (p) => String(p.id) === c.sourceId,
    );
    if (!player) return;
    setAttributes(player);
    const section = toSection(player);
    const entries = section.list.flatMap((e) => (Array.isArray(e) ? [] : [e]));
    const stats = entries.find((e) => e.type === "guideTable");
    const lists = entries.filter((e): e is List => e.type === "list");
    const byId = (id: string) => lists.find((l) => l.id === id)!;
    const skills = byId("charSkills");

    const basic: List = {
      id: "combatBasic",
      type: "list",
      name: "Habilidades Básicas",
      headers: ["Habilidade", "Tags"],
      render: ["skillName", "tags"],
      list: basicEntries(player),
    };
    const tables: List[] = [
      basic,
      {
        ...skills,
        list: [
          ...byId("charSpecies").list,
          ...byId("charFunction").list,
          ...skills.list,
        ],
      },
      byId("charItems"),
    ];

    view.renderTopics(
      content,
      document.createElement("nav"),
      [...(stats ? [stats] : []), ...tables].map((e) => {
        const t = e.type === "list" ? Compendium.toGuideTable(e) : e;
        return {
          id: t.id,
          title: t.name,
          body: view.renderTable(t.headers, t.content, Compendium.keywords),
        };
      }),
    );

    const heading = content.querySelector<HTMLElement>(
      '.topic[id$="-info"] h2',
    );
    if (heading) {
      addStatus(heading, player, () => {
        Compendium.updateCharacter(player);
        card.dispatchEvent(new Event("change"));
      });
      addReaction(heading.parentElement!, c);
    }

    content
      .querySelector<HTMLTableElement>(".topic table") // tabela de atributos
      ?.querySelectorAll("td")
      .forEach((td) => (td.style.textAlign = "center"));

    addExpand(content, { ...section, list: tables });

    addUsable(
      content,
      section.id,
      tables,
      tag,
      content.querySelector<HTMLElement>(".table-row"),
      undefined,
      player,
    );

    // Itens ocupam a linha de baixo
    const items = content.querySelector<HTMLElement>("#charItems");
    if (items) {
      items.style.flexBasis = "100%";
      items.parentElement!.style.marginTop = "16px";
    }
  }
  card.append(content);
};

/** Há efeito "rest" ainda não marcado como Usado? */
const hasRest = (c: Combatant) => {
  const rest = (
    ref: Reference,
    parent?: ReturnType<typeof Compendium.resolve>,
  ) => {
    const info = Compendium.resolve({ ...ref, type: "reference" }, parent);
    return (
      "tags" in info &&
      !!info.tags?.some((t) => (typeof t === "string" ? t : t.tag) === "rest")
    );
  };

  if (c.type === "enemy") {
    const e = Compendium.resolve({ id: c.sourceId, type: "reference" });
    return e.type === "enemy" && e.skills.some((r) => rest(r, e));
  }

  const p = Compendium.characters.find((x) => String(x.id) === c.sourceId);
  if (!p) return false;
  const available = (list: string, refs: Reference[]) =>
    refs.some(
      (r) =>
        rest(r) &&
        !localStorage.getItem(`used:character-${p.id}-info:${list}:${r.id}`),
    );
  return (
    available("charSkills", [p.species, p.function, ...p.skills]) ||
    available("charItems", p.items)
  );
};

const addReaction = (header: HTMLElement, c: Combatant) => {
  const check = document.createElement("input");
  check.type = "checkbox";
  check.checked = !!c.reactionUsed;
  check.addEventListener("change", () => {
    c.reactionUsed = check.checked;
    saveCombats();
  });
  const label = field("Reação", check);
  label.style.cssText = "flex-direction:row;align-items:center;gap:4px";
  header.append(label);
};

const GLOW = "0 0 8px 2px darkgreen";

const renderTurns = (combat: Combat, box: HTMLElement) => {
  const bar = document.createElement("div");
  bar.style.cssText =
    "display:flex;align-items:flex-end;gap:12px;margin-bottom:12px";
  const strip = document.createElement("div");
  strip.style.cssText =
    "display:flex;gap:8px;overflow:hidden;padding:20px 12px 12px 32px";

  const card = document.createElement("div");
  card.style.cssText =
    "margin:12px 0;padding:0 12px;border:1px solid var(--border);border-radius:var(--radius)";

  let selected: string | undefined; // nome da criatura selecionada

  let activeName = "";
  const paintMarks = () =>
    box.querySelectorAll<HTMLElement>("[data-name]").forEach((el) => {
      const c = combat.members.find((m) => m.name === el.dataset.name);
      const marks = el.querySelector(".marks")?.children;
      if (!c || !marks) return;

      const source =
        c.type === "player"
          ? Compendium.characters.find((p) => String(p.id) === c.sourceId)
          : c;
      el.querySelector(".conditions")?.replaceChildren(
        ...(source?.conditions ?? []).map((id) => {
          const keyword = Compendium.keywords[id];
          const icon = document.createElement("span");
          icon.style.cssText =
            "width:10px;height:10px;font-size:10px;line-height:10px";
          icon.style.color = keyword?.color ?? "";
          icon.textContent = keyword?.icon ?? "";
          icon.title = view.toPlain(keyword?.text ?? id);
          return icon;
        }),
      );

      const colors = [
        hasRest(c) ? "darkred" : "",
        c.reactionUsed ? "" : "darkorange",
        c.name === activeName ? "darkcyan" : "",
      ];
      colors.forEach((color, i) => {
        (marks[i] as HTMLElement).style.background = color;
      });
    });
  // Atualiza ao marcar "Reação" ou "Usado"
  card.addEventListener("change", paintMarks);

  const draw = () => {
    const turns = new Map<string, Combatant[]>();
    [...combat.members].sort(byTurn).forEach((c) => {
      const key = `${c.type}:${c.sourceId}:${c.order}`;
      turns.set(key, [...(turns.get(key) ?? []), c]);
    });

    // Dentro do grupo, age primeiro o maior número
    const list = [...turns.values()].map((g) =>
      g.sort((a, b) => numberOf(b) - numberOf(a)),
    );
    const len = list.length;
    const current = (combat.turn ?? 0) % len;
    const sub = (combat.sub ?? 0) % list[current]!.length;
    const active = list[current]![sub]!;
    const round = combat.round ?? 1;
    const first = (current - 1 + len) % len; // começa no turno anterior

    const items = list.map((_, pos) => {
      const i = (first + pos) % len;
      const group = list[i]!;
      const item = document.createElement("div");
      item.style.cssText = "display:flex;align-items:stretch;gap:8px";

      if (i === 0) {
        const mark = document.createElement("span");
        mark.style.cssText =
          "position:relative;width:3px;background:var(--primary)";
        const text = document.createElement("small");
        text.textContent = `Rodada ${current <= 1 ? round : round + 1}`;
        text.style.cssText =
          "position:absolute;bottom:100%;left:50%;transform:translateX(-50%);font-weight:600;white-space:nowrap";
        mark.append(text);
        item.append(mark);
      }

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tab-btn";
      btn.style.cssText = "width:auto;white-space:nowrap";
      if (i === current) {
        btn.style.background = "lightgreen";
        btn.style.boxShadow = GLOW;
      } else if (group.some((m) => m.name === selected))
        btn.style.background = "lightblue";
      else if (pos === 0) {
        btn.style.background = "var(--inactive)";
        btn.style.color = "var(--inactive-text)";
      }
      btn.addEventListener("click", () => {
        selected = i === current ? undefined : group[0]!.name;
        draw();
      });
      btn.textContent =
        i === current
          ? label(active, combat.members)
          : group.length > 1
            ? `${baseName(group[0]!)} (${group.length})`
            : label(group[0]!, combat.members);
      item.append(btn);
      return item;
    });
    strip.replaceChildren(...items);

    // Destaca o card da criatura atual
    const shown = combat.members.find((m) => m.name === selected) ?? active;
    box.querySelectorAll<HTMLElement>("[data-name]").forEach((el) => {
      const name = el.dataset.name;
      el.style.boxShadow = name === active.name ? GLOW : "";
      el.style.background =
        name === active.name
          ? "lightgreen"
          : name === shown.name
            ? "lightblue"
            : "";
      el.onclick = () => {
        selected = name;
        draw();
      };
    });
    showInfo(
      card,
      shown,
      label(shown, combat.members),
      shown.name === active.name ? "action" : "reaction",
    );
    activeName = active.name;
    paintMarks();
    return { current, len, sub, size: list[current]!.length, active };
  };

  // No início do turno a reação é recuperada
  const startTurn = () => {
    delete draw().active.reactionUsed;
    saveCombats();
    draw();
  };

  const next = button("Próximo turno", () => {
    selected = undefined;
    const { current, len, sub, size } = draw();

    // Ainda há criaturas no grupo: não desliza a linha
    if (sub + 1 < size) {
      combat.sub = sub + 1;
      saveCombats();
      startTurn();
      return;
    }

    const shift = (strip.firstElementChild as HTMLElement).offsetWidth + 8;
    combat.sub = 0;
    combat.turn = (current + 1) % len;
    if (!combat.turn) combat.round = (combat.round ?? 1) + 1;
    saveCombats();
    startTurn();
    strip.animate(
      [{ transform: `translateX(${shift}px)` }, { transform: "translateX(0)" }],
      { duration: 300, easing: "ease-out" },
    );
  });

  draw();
  next.style.marginBottom = "12px";
  bar.append(strip, next);
  return { bar, card };
};

const renderCombat = (box: HTMLElement, members: Combatant[]) => {
  const row = document.createElement("div");
  row.className = "side-row";

  groups.forEach(([group, title]) => {
    const panel = document.createElement("div");
    panel.className = "topic";
    const heading = document.createElement("h2");
    heading.textContent = title;

    const field = document.createElement("div");
    field.style.cssText = "display:grid;grid-template-columns:1fr 1fr;gap:8px";

    // Frentes voltadas para o centro
    const columns = group === "0" ? ["back", "front"] : ["front", "back"];
    columns.forEach((line) => {
      const column = document.createElement("div");
      column.style.cssText =
        "display:flex;flex-direction:column;gap:8px;padding:8px;min-height:240px;background:var(--bg);border-radius:var(--radius)";
      const lineTitle = document.createElement("strong");
      lineTitle.textContent = line === "front" ? "Frente" : "Fundo";
      column.append(
        lineTitle,
        ...members
          .filter((c) => c.group === group && c.line === line)
          .sort(byTurn)
          .map((c) => {
            const btn = creatureButton(c);
            btn.lastChild!.textContent = label(c, members);
            return btn;
          }),
      );
      field.append(column);
    });

    panel.append(heading, field);
    row.append(panel);
  });
  box.append(row);
};

const renderSetup = (box: HTMLElement) => {
  setAttributes(); // sem criatura selecionada na montagem
  const row = document.createElement("div");
  row.className = "side-row";
  row.append(...groups.map(([id, title]) => renderGroup(id, title)));

  const redraw = () =>
    [...row.children].forEach((p) => p.dispatchEvent(new Event("redraw")));
  row.addEventListener("changed", redraw);

  const roll = button("Rolar ordem", () => {
    rollOrder();
    redraw();
  });
  const create = button("Criar combate", createCombat);
  create.style.marginLeft = "8px";
  box.append(roll, create, row);
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const spinSlot = async (die: HTMLElement, value: number) => {
  const faces = [value, ...Array.from({ length: 10 }, d6)];
  const strip = document.createElement("span");
  strip.style.cssText = "display:block;white-space:pre;line-height:28px";
  strip.textContent = faces.join("\n");

  die.style.display = "block";
  die.style.overflow = "hidden";
  die.style.textAlign = "center";
  die.replaceChildren(strip);

  await strip.animate(
    [
      { transform: `translateY(-${(faces.length - 1) * 28}px)` },
      { transform: "translateY(0)" },
    ],
    { duration: 500, easing: "cubic-bezier(.2,.8,.3,1.05)", fill: "forwards" },
  ).finished;
  die.style.display = "grid"; // o textContent do showDie substitui a fita
};

const critSounds = [1, 2, 3, 4, 5, 6].map(
  (n) => new Audio(`${import.meta.env.BASE_URL}assets/sounds/crit${n}.mp3`),
);

const maxHitsSound = new Audio(
  `${import.meta.env.BASE_URL}assets/sounds/maxHits.mp3`,
);
const perfectCritSound = new Audio(
  `${import.meta.env.BASE_URL}assets/sounds/perfectCrit.mp3`,
);

let soundOn = true;

// Resolve quando o som termina (ou falha)
const play = (audio: HTMLAudioElement) =>
  new Promise<void>((resolve) => {
    if (!soundOn) return resolve();
    const copy = audio.cloneNode() as HTMLAudioElement;
    copy.onended = copy.onerror = () => resolve();
    copy.play().catch(() => resolve());
  });

let lastCrit = Promise.resolve();

// Após o sexto crítico, repete o último som
const playCrit = () => {
  lastCrit = play(critSounds[Math.min(critCount++, critSounds.length - 1)]!);
};

let critCount = 0; // críticos na rolagem atual

const createDie = (extra: boolean) => {
  const die = document.createElement("span");
  die.style.cssText =
    "display:grid;place-items:center;width:32px;height:32px;border:2px solid var(--border);border-radius:6px;font-weight:700;transition:transform .05s";
  if (extra) die.style.background = "var(--bg)"; // extras e explosões
  die.textContent = "?";
  return die;
};

const showDie = async (
  die: HTMLElement,
  value: number,
  hit: boolean,
  animate: boolean,
  slot: boolean,
  focus: boolean,
) => {
  if (animate && slot) await spinSlot(die, value);
  for (let i = 1; animate && !slot && i <= 6; i++) {
    die.textContent = String(d6());
    die.style.transform = `rotate(${i * 60}deg)`;
    await sleep(50);
  }
  die.style.transform = "";
  die.textContent = String(value);
  // Destaque: acerto, crítico (6) e falha crítica (1)
  if (hit) {
    die.style.borderColor = "#3fa34d";
    die.style.boxShadow = "0 0 6px #3fa34d99";
  }
  if (value >= (focus ? 5 : 6)) {
    die.style.background = "lightgreen";
    if (animate) playCrit();
  }
  if (value === 1 && !focus) die.style.background = "lightcoral";
};

const renderDiceRoller = (box: HTMLElement) => {
  const title = document.createElement("h2");
  title.textContent = "Rolagem de d6";
  const dice = numberInput(1);
  const ca = numberInput(0);
  dice.min = "1";
  dice.max = "5";
  ca.min = "-3";
  ca.max = "3";
  dice.style.width = ca.style.width = "4rem";

  ca.type = "text";
  ca.style.textAlign = "center";

  // Limita a -3..+3, formata com sinal e destaca valores diferentes de 0
  const clampCa = (value = Number(ca.value)) => {
    const mod = Math.min(3, Math.max(-3, Math.trunc(value) || 0));
    ca.value = mod > 0 ? `+${mod}` : String(mod);
    ca.style.backgroundColor =
      mod > 0 ? "lightgreen" : mod < 0 ? "lightcoral" : "";
    ca.style.fontWeight = mod ? "700" : "";
    return mod;
  };
  ca.addEventListener("change", () => clampCa());

  const caMinus = button("−", () => clampCa(Number(ca.value) - 1));
  const caPlus = button("+", () => clampCa(Number(ca.value) + 1));
  dice.style.height = ca.style.height = "24px";
  caMinus.style.cssText = caPlus.style.cssText =
    "height:24px;min-width:24px;padding:0";

  const caField = document.createElement("div");
  caField.style.cssText = "display:flex;align-items:flex-end;gap:4px";
  caField.append(caMinus, field("CA", ca), caPlus);

  const explode = document.createElement("input");
  explode.type = "checkbox";
  const result = document.createElement("div");
  result.style.cssText = "margin:12px 0;text-align:left";

  const showResult = ([hits, crits, fails]: number[] = [], mult = 1) => {
    const main = document.createElement("strong");
    main.style.cssText = "display:block;font-size:1.6rem;color:var(--primary)";
    main.textContent = `Acertos: ${hits ?? "–"}`;
    if (mult > 1) {
      main.textContent += ` x ${mult}`;
      if (hits !== undefined) main.textContent += ` = ${hits * mult}`;
    }

    const detail = document.createElement("span");
    detail.style.cssText =
      "display:flex;flex-wrap:wrap;gap:4px 32px;font-size:1.05rem";
    detail.append(
      ...[`Críticos: ${crits ?? "–"}`, `Falhas críticas: ${fails ?? "–"}`].map(
        (text) =>
          Object.assign(document.createElement("span"), { textContent: text }),
      ),
    );
    result.replaceChildren(main, detail);
  };
  showResult();

  const animate = document.createElement("input");
  animate.type = "checkbox";
  animate.setAttribute("role", "switch");
  animate.checked = true;
  const animateLabel = document.createElement("label");
  animateLabel.className = "log-switch";
  animateLabel.style.position = "static";
  animateLabel.append(animate, "Animação");

  let delay = 300; // pausa entre dados, em ms
  const speed = document.createElement("div");
  speed.className = "panel-tabs";
  (
    [
      ["Normal", 300],
      ["Rápida", 50],
    ] as const
  ).forEach(([text, ms]) => {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = ms === delay ? "tab-btn active" : "tab-btn";
    tab.textContent = text;
    tab.addEventListener("click", () => {
      delay = ms;
      view.activateBtn(speed, tab);
    });
    tab.style.cssText = "padding:3px 8px;font-size:0.75rem";
    speed.append(tab);
  });

  const area = document.createElement("div");
  area.className = "form-row";
  area.style.cssText = "flex-direction:column;gap:8px;margin-top:12px";

  // Espaço reservado mesmo com a linha vazia
  const diceRow = () => {
    const div = document.createElement("div");
    div.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;min-height:32px";
    return div;
  };
  const normalRow = diceRow();
  const extraRow = diceRow();
  const explosionRow = diceRow();
  area.append(normalRow, extraRow, explosionRow);

  const extraDice = numberInput(0);
  extraDice.min = "0";
  extraDice.style.width = "4rem";
  extraDice.style.height = "24px";

  const focus = document.createElement("input");
  focus.type = "checkbox";

  const crit2x = document.createElement("input");
  crit2x.type = "checkbox";

  const banner = document.createElement("div");
  const announce = (text: string, color: string) => {
    const msg = document.createElement("strong");
    msg.textContent = text;
    msg.style.cssText = `display:block;margin:8px 0;text-align:center;font-size:1.3rem;color:${color}`;
    banner.append(msg);
  };

  // Definido enquanto há uma rolagem na tela
  let addDie: (() => void) | undefined;

  // Trava o que define a rolagem (o + continua liberado)
  const lock = (locked: boolean) =>
    [
      btn,
      dice,
      extraDice,
      ca,
      caMinus,
      caPlus,
      explode,
      focus,
      reset,
      crit2x,
    ].forEach((el) => (el.disabled = locked));

  const btn = button("Rolar", () => {
    const count = Math.min(5, Math.max(1, Math.floor(Number(dice.value)) || 1));
    const bonus = Math.max(0, Math.floor(Number(extraDice.value)) || 0);
    const mod = clampCa();
    dice.value = String(count);
    extraDice.value = String(bonus);

    const focused = focus.checked;
    const doubling = crit2x.checked;
    const exploding = explode.checked;
    const critMin = focused ? 5 : 6;
    // Críticos sempre acertam, exceto com CA -3
    const minHit = focused && mod > -3 ? Math.min(4 - mod, 5) : 4 - mod;

    const rolls = Array.from({ length: count + bonus }, d6);
    const lines = [
      `🎲 ${count}d6 (CA ${mod}): ${rolls.slice(0, count).join(", ")}`,
    ];
    if (bonus) lines.push(`➕ Extras: ${rolls.slice(count).join(", ")}`);
    if (focused) lines.push("🎯 Foco");
    if (doubling) lines.push("✖️ Crit. 2x");

    const elements = resetDice();
    banner.replaceChildren();
    showResult();
    diceLog.textContent = "";
    critCount = 0; // cada rolagem começa no som 1

    let i = 0; // próximo dado a mostrar

    let mult = 1;

    // Dados do + já na tela, aguardando a rolagem
    const pending: HTMLElement[] = []; // dados do + aguardando a rolagem
    let maxDone = false;
    let perfectDone = false;

    const settle = async () => {
      lock(true);
      while (i < rolls.length || pending.length) {
        let die = elements[i];
        if (i === rolls.length) {
          die = pending.shift()!;
          rolls.push(d6());
          lines.push(`➕ Extra: ${rolls[i]}`);
        }
        const value = rolls[i]!;
        if (i && animate.checked) await sleep(delay);
        if (!die) {
          die = createDie(true); // explosão
          explosionRow.append(die);
        }
        await showDie(
          die,
          value,
          value >= minHit,
          animate.checked,
          slot.checked,
          focused,
        );
        if (doubling && value >= critMin) {
          mult *= 2;
          showResult([], mult); // aparece junto do som do crítico
        }
        if (exploding && value >= critMin) {
          rolls.push(d6());
          lines.push(`💥 Explosão: ${rolls.at(-1)}`);
        }
        i++;
      }

      const hits = rolls.filter((r) => r >= minHit).length;
      const crits = rolls.filter((r) => r >= critMin).length;
      const fails = focused ? 0 : rolls.filter((r) => r === 1).length;
      showResult([hits, crits, fails], mult);
      diceLog.textContent = lines.join("\n");

      // Cada mensagem aparece só uma vez por rolagem
      const animated = animate.checked;
      if (hits * mult >= count + bonus && !maxDone) {
        maxDone = true;
        if (animated) await lastCrit;
        announce("Acertos Máximos!", "#3fa34d");
        if (animated) await play(maxHitsSound);
      }
      if (maxDone && crits >= 6 && !perfectDone) {
        perfectDone = true;
        if (animated) await sleep(300);
        announce("ROLAGEM PERFEITA!!!", "var(--accent)");
        if (animated) await play(perfectCritSound);
      }

      if (pending.length) await settle();
      else {
        lock(false);
        clampCa(0); // volta para 0 ao fim da rolagem
      }
    };

    addDie = () => {
      const die = createDie(true);
      extraRow.append(die);
      pending.push(die);
      if (!btn.disabled) settle();
    };

    settle();
  });

  // Recria os dados normais e extras, e os devolve em ordem de rolagem
  const resetDice = () => {
    const count = Math.min(5, Math.max(1, Math.floor(Number(dice.value)) || 1));
    const bonus = Math.max(0, Math.floor(Number(extraDice.value)) || 0);
    const normal = Array.from({ length: count }, () => createDie(false));
    const extras = Array.from({ length: bonus }, () => createDie(true));
    normalRow.replaceChildren(...normal);
    extraRow.replaceChildren(...extras);
    explosionRow.replaceChildren();
    return [...normal, ...extras];
  };

  const preview = () => {
    if (btn.disabled) return; // não interrompe uma rolagem
    addDie = undefined;
    resetDice();
  };

  dice.addEventListener("input", preview);
  extraDice.addEventListener("input", preview);
  preview();

  const row = (css: string, ...items: HTMLElement[]) => {
    const div = document.createElement("div");
    div.className = "form-row";
    div.style.cssText = css;
    div.append(...items);
    return div;
  };
  const check = (text: string, input: HTMLInputElement) => {
    const label = field(text, input);
    label.style.cssText = "flex-direction:row;align-items:center";
    return label;
  };

  btn.style.cssText = "width:100%;height:36px";

  const plus = button(ICONS["+"]!, () => {
    if (addDie) return addDie();
    extraDice.value = String((Number(extraDice.value) || 0) + 1);
    preview();
  });
  plus.style.cssText = "height:24px;min-width:24px;padding:0";
  plus.setAttribute("aria-label", "Adicionar dado extra");

  const extraField = document.createElement("div");
  extraField.style.cssText = "display:flex;align-items:flex-end;gap:4px";
  extraField.append(field("Extras", extraDice), plus);

  const reset = button("Resetar", () => {
    dice.value = "1";
    extraDice.value = "0";
    clampCa(0);
    explode.checked = crit2x.checked = focus.checked = false;
    banner.replaceChildren();
    showResult();
    preview();
  });
  reset.style.height = "36px";

  const actions = document.createElement("div");
  actions.style.cssText = "display:flex;gap:8px";
  actions.append(btn, reset);
  btn.style.cssText = "flex:1;width:auto;height:36px";

  const form = row(
    "flex-direction:column;gap:10px",
    row(
      "display:grid;grid-template-columns:repeat(3,auto);justify-content:start",
      field("Dados", dice),
      extraField,
      caField,
    ),
    row(
      "",
      check("Crit. Explosivo", explode),
      check("Crit. 2x", crit2x),
      check("Foco", focus),
    ),
    actions,
  );

  box.classList.add("side-panel");
  box.hidden = false;
  speed.style.marginBottom = "0";

  const slot = document.createElement("input");
  slot.type = "checkbox";
  slot.setAttribute("role", "switch");
  slot.checked = true;
  const slotLabel = document.createElement("label");
  slotLabel.className = "log-switch";
  slotLabel.style.position = "static";
  slotLabel.append(slot, "Caça-níquel");

  animateLabel.style.flexDirection = slotLabel.style.flexDirection = "row";

  const sound = document.createElement("input");
  sound.type = "checkbox";
  sound.setAttribute("role", "switch");
  sound.checked = soundOn;
  sound.addEventListener("change", () => (soundOn = sound.checked));
  const soundLabel = document.createElement("label");
  soundLabel.className = "log-switch";
  soundLabel.style.cssText = "position:static;flex-direction:row";
  soundLabel.append(sound, "Som");

  const controls = row(
    "align-items:center;gap:12px;padding-bottom:10px;margin-bottom:12px;border-bottom:1px solid var(--border)",
    animateLabel,
    slotLabel,
    soundLabel,
    speed,
  );

  animate.addEventListener("change", () => {
    slotLabel.hidden = soundLabel.hidden = speed.hidden = !animate.checked;
  });

  box.style.minWidth = "0";

  form.prepend(attributeBar);
  applyDice = (value) => {
    if (dice.disabled) return false;
    dice.value = String(value);
    preview();
    return true;
  };
  rollDice = () => btn.click();
  // Digitar outro valor ou resetar desmarca o atributo
  dice.addEventListener("input", clearAttribute);
  reset.addEventListener("click", clearAttribute);

  box.replaceChildren(
    title,
    controls,
    form,
    area,
    result,
    banner,
    orderLog,
    diceLog,
  );
};

export const CombatModule: SectionPage = new SectionPage({
  partial: `${import.meta.env.BASE_URL}combat.html`,
  getSections: () => [section, ...combats.map((c) => c.section)],
  onRender: (box) => {
    const combat = combats.find((c) => c.section === CombatModule.selected);
    if (combat) {
      renderCombat(box, combat.members);
      const turns = renderTurns(combat, box);
      box.prepend(turns.bar);
      box.append(turns.card);
      const title = document.createElement("h2");
      title.textContent = combat.section.name;
      const header = document.createElement("div");
      header.style.cssText =
        "display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:8px";
      const remove = button("Deletar combate", async () => {
        if (!confirm(`Deletar ${combat.section.name}?`)) return;
        combats.splice(combats.indexOf(combat), 1);
        saveCombats();
        await CombatModule.init();
        CombatModule.selectSection(0); // volta para a montagem
      });
      remove.classList.add("danger");
      header.append(title, remove);
      box.prepend(header);
    } else renderSetup(box);
    const toc = document.getElementById("toc");
    if (toc) renderDiceRoller(toc);
  },
});
