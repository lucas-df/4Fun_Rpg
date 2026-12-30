import { SectionPage } from "../pageBuilder/pageBuilder.js";
import { Compendium } from "../compendium/compendium.js";
import { ViewModule, markArea } from "../view.js";
import { rollRewards } from "../generator/generator.js";
import type {
  Clash,
  Dungeon,
  Info,
  Reference,
} from "../compendium/compendium.js";
type Area = Dungeon["map"][number][number];

const contentLabels: Record<Area["content"][number], string> = {
  none: "Vazio",
  uniqueEncounter: "Encontro Especial de Covil",
  creatureHazard: "Encontro de Inimigo",
  ambientHazard: "Perigo da Vegetação ou Terreno",
  blockedPassage: "Obstáculo ou Passagem Impedida",
  trap: "Armadilha ou Emboscada",
  combat: "Combate",
  secretPath: "Passagem Secreta",
  shelter: "Abrigo",
  foundFood: "Suprimentos",
  friendlyShelter: "Abrigo com Encontro amigável",
  shopShelter: "Abrigo com Mercador",
  hiddenTreasure: "Tesouro Escondido",
  extraResources: "Recursos Naturais x3",
  monsterHouse: "Monster House",
};

let players = 4;

const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)]!;

/** Sorteia um confronto e os inimigos, com uma rolagem em areaEnemies por jogador. */
const rollCombat = (
  clashes: Clash[],
  playerCount: number,
  multiplier: number,
  onFound?: (refs: Reference[]) => void,
): Node => {
  const table = Compendium.resolve({ id: "areaEnemies", type: "reference" });
  if (table.type !== "guideTable" || !clashes.length)
    return document.createTextNode("Nenhum confronto disponível.");

  const clash = pick(clashes);
  const enemies = clash.enemies
    .map((r) => Compendium.resolve(r))
    .flatMap((e) => (e.type === "enemy" ? [e] : []));

  const lines = [`Confronto: ${clash.name}`];
  const found = new Map<string, { name: string; qty: number }>();

  for (let p = 0; p < playerCount * multiplier; p++) {
    const die = Math.floor(Math.random() * table.content.length) + 1;
    const result = table.content[die - 1]![0]!; // ex.: "2x Lacaios"
    lines.push(`🎲 d${table.content.length}: ${die} → ${result}`);

    const rank = result.includes("Lacaio")
      ? "lackey"
      : result.includes("Chefe")
        ? "boss"
        : "rival";
    const options = enemies.filter((e) => e.rank === rank);

    for (let i = 0; i < parseInt(result); i++) {
      const enemy = pick(options);
      const item = found.get(enemy.id) ?? { name: enemy.name, qty: 0 };
      item.qty++;
      found.set(enemy.id, item);
    }
  }
  if (multiplier > 1) lines.push(`Monster House: rolagens x${multiplier}`);

  onFound?.(
    [...found].map(([id, e]) => ({ id, type: "reference", quantity: e.qty })),
  );

  const text = document.createElement("p");
  text.className = "roll-log";
  text.style.whiteSpace = "pre-wrap";
  text.textContent = lines.join("\n");

  const wrap = document.createElement("div");
  wrap.append(
    text,
    ViewModule.renderTable(
      ["Qtd.", "Inimigo"],
      [...found].map(([id, e]) => [`${e.qty}x`, `[[${id}:${e.name}]]`]),
      Compendium.keywords,
    ),
  );
  return wrap;
};

const d6 = () => Math.floor(Math.random() * 6) + 1;

/** Caminhos na ordem da mappingTable. */
const paths: Area["path"][] = [
  { id: "noway", desc: "Sem Saída", ways: 0 },
  { id: "twoway", desc: "Bifurcação", ways: 2 },
  { id: "crossway", desc: "Encruzilhada", ways: 3 },
  { id: "medWay", desc: "Área Normal (Média)", ways: 1 },
  { id: "bigWay", desc: "Área Normal (Grande)", ways: 1 },
  { id: "special", desc: "Área Especial", ways: 1 },
];

/** Troca o branch da saída com um branch sorteado (apenas visual). */
const shuffleExit = (floor: Area[]) => {
  const from = floor.find((a) => a.exit)!.branch;
  const count = Math.max(...floor.map((a) => a.branch)) + 1;
  const to = Math.floor(Math.random() * count);
  floor.forEach((a) => {
    if (a.branch === from) a.branch = to;
    else if (a.branch === to) a.branch = from;
  });
};

/** Mapeia um andar e registra cada rolagem em `log`. */
const rollFloor = (d: Dungeon, log: string[]): Area[] => {
  const dice = Array.from({ length: d.diff }, d6);
  const total = dice.reduce((a, b) => a + b, 0);
  log.push(`🎲 Profundidade: ${dice.join(" + ")} = ${total}`);

  const floor: Area[] = [];
  const pending: { from: number; depth: number }[] = [];
  let branch = 0;
  let depth = 0;

  // No log, {aN} e {bN} viram o número e o branch finais da área de índice N
  const add = (path: Area["path"], exit = false) => {
    const i = floor.length;
    const roll = d6();
    const wild = roll > d.exp;
    floor.push({
      id: i,
      type: "area",
      branch,
      depth,
      path,
      wild,
      exit,
      content: ["none"],
    });
    log.push(
      `**Área {a${i}}** (branch {b${i}}, depth ${depth}): ${path.desc}`,
      `🎲 Selvagem d6: ${roll} → ${wild ? "Sim" : "Não"}`,
    );
    return i;
  };

  /** Retoma o branch pendente mais antigo, seguindo a ordem de criação. */
  const nextBranch = () => {
    const start = pending.shift()!;
    depth = start.depth;
    branch++;
    log.push(
      `↳ Branch {b${floor.length}}: sai da Área {a${start.from}}, começa no depth ${depth}`,
    );
  };

  while (depth < total) {
    const die = d6();
    let path = paths[die - 1]!;
    log.push("", `🎲 Caminho d6: ${die} → ${path.desc}`);
    if (path.id === "noway" && !pending.length) {
      path = { id: "smallWay", desc: "Área Normal (Pequena)", ways: 1 };
      log.push("Sem outros branchs: vira Área Pequena");
    }
    // Limite de 6 x DIF branchs (atual + pendentes + novos)
    if (path.ways > 1 && branch + pending.length + path.ways > 6 * d.diff) {
      path = paths[3]!; // Área Normal (Média)
      log.push("Limite de branchs: vira Área Média");
    }
    const i = add(path);
    for (let w = 1; w < path.ways; w++) {
      pending.push({ from: i, depth: depth + 1 });
      log.push(`Branch pendente na Área {a${i}}`);
    }

    if (path.ways) depth++;
    else nextBranch();
  }

  log.push("", "**Saída**");
  add({ id: "exit", desc: "Saída", ways: 1 }, true);

  while (pending.length) {
    log.push("", "**Fechando branch pendente**");
    nextBranch();
    add(paths[0]!);
  }

  shuffleExit(floor);

  // Mesma ordem de numeração do mapa: depth e depois branch
  const order = [...floor].sort(
    (a, b) => a.depth - b.depth || a.branch - b.branch,
  );
  log.forEach((line, j) => {
    log[j] = line.replace(/\{([ab])(\d+)\}/g, (_, key, i) => {
      const area = floor[Number(i)]!;
      return String(key === "a" ? order.indexOf(area) + 1 : area.branch);
    });
  });

  return floor;
};

const showFloorLog = (log: string[]) => {
  const toc = document.getElementById("toc");
  if (!toc) return;
  toc.hidden = false;
  toc.classList.add("area-info");

  const body = document.createElement("p");
  body.className = "roll-log";
  body.style.whiteSpace = "pre-wrap";
  body.append(ViewModule.parseText(log.join("\n")));
  ViewModule.renderTopics(toc, document.createElement("nav"), [
    { id: "floor-log", title: "Geração do Andar", body },
  ]);
};

/** Mapeia um andar e gera conteúdo, combate e recompensas de cada área. */
const generateFloor = (d: Dungeon, index: number, log: string[]): Area[] => {
  log.push(`**Andar ${index + 1}**`);
  const floor = rollFloor(d, log);
  [...floor]
    .sort((a, b) => a.depth - b.depth || a.branch - b.branch)
    .forEach((a, i) => {
      log.push("", `**Conteúdo da Área ${i + 1}**`, rollContent(d, a));
      generateArea(d, a, index + 1);
    });
  log.push("");
  return floor;
};

type EncounterKey = keyof Dungeon["encounters"];

/** Tipos de encontro, na ordem das linhas da contentTable. */
const encounterTypes: EncounterKey[] = [
  "uniqueEncounter",
  "creatureHazard",
  "ambientHazard",
  "blockedPassage",
  "trap",
];

const isEncounter = (c: string): c is EncounterKey =>
  (encounterTypes as string[]).includes(c);

const encounterName = (d: Dungeon, key: EncounterKey) => {
  const ref = d.encounters[key];
  if (!ref) return "Não definido";
  const title = Compendium.getTitle(Compendium.resolve(ref)).trim();
  return `[[${ref.id}:${title}]]`;
};

/** Conteúdo escondido, na ordem das linhas de wildAreas e exploredAreas. */
const hiddenContent = (a: Area): Area["content"] =>
  a.wild
    ? [
        "secretPath",
        "shelter",
        "foundFood",
        "extraResources",
        "friendlyShelter",
        "monsterHouse",
      ]
    : [
        "secretPath",
        "shelter",
        "foundFood",
        "hiddenTreasure",
        "shopShelter",
        "monsterHouse",
      ];

/** Entrada da tabela da área na linha indicada. */
const hiddenEntry = (a: Area, index: number) => {
  const id = a.wild ? "wildAreas" : "exploredAreas";
  const entry = Compendium.lists().find((l) => l.id === id)?.list[index];
  return entry && Compendium.resolve(entry);
};

/** Registro das rolagens de conteúdo de cada área. */
const contentLogs = new WeakMap<Area, string>();

/** Rola a contentTable, atualiza a área e devolve o registro das rolagens. */
const rollContent = (d: Dungeon, a: Area): string => {
  const table = Compendium.resolve({ id: "contentTable", type: "reference" });
  if (table.type !== "guideTable") return "Tabela não encontrada.";

  const die = d6();
  const result = table.content[die - 1]![0]!;
  const lines = [`🎲 Conteúdo d6: ${die} → ${result}`];
  const content: Area["content"] = [];
  let combat = result.includes("Inimigos");

  if (result.includes("Encontro")) {
    let roll = d6();
    // 6: Encontro + Inimigos, rola novamente o encontro
    while (roll === 6) {
      combat = true;
      lines.push("🎲 Encontro d6: 6 → Encontro + Inimigos");
      roll = d6();
    }
    const key = encounterTypes[roll - 1]!;
    content.push(key);
    const flavor = d.encounters[key]?.extraFlavor;
    lines.push(
      `🎲 Encontro d6: ${roll} → ${encounterName(d, key)}${flavor ? `\n${flavor}` : ""}`,
    );
  }
  if (combat) content.push("combat");
  else delete a.enemies;

  // Área Especial rola um novo conteúdo escondido; as demais mantêm o que têm
  let hidden: Area["content"] = a.content.filter(
    (c) => c !== "none" && c !== "combat" && !isEncounter(c),
  );
  if (a.path.id === "special") {
    const roll = d6();
    const found = hiddenContent(a)[roll - 1]!;
    hidden = [found];
    const flavor = d.specialFlavors?.[found];
    lines.push(
      `🎲 Escondido d6: ${roll} → ${contentLabels[found]}${flavor ? `\n${flavor}` : ""}`,
    );
  }
  content.push(...hidden);
  a.content = content.length ? content : ["none"];

  const text = lines.join("\n");
  contentLogs.set(a, text);
  return text;
};

/** Resultados já rolados de cada área. */
const results = new WeakMap<Area, { combat?: Node; rewards?: Node }>();

const rollAreaCombat = (d: Dungeon, a: Area) =>
  rollCombat(
    a.wild ? d.wildEnemyList : d.enemyList,
    players,
    a.content.includes("monsterHouse") && a.content.includes("combat") ? 3 : 1,
    (refs) => (a.enemies = refs),
  );

const rollAreaRewards = (d: Dungeon, a: Area, level: number) =>
  rollRewards(a.wild, level, d.diff, d.uniqueResource, a.content, (items) => {
    a.rewards = items.map((i) => ({
      id: i.id,
      type: "reference",
      quantity: i.qty,
    }));
  });

/** Rola combate e recompensas quando o conteúdo da área pede. */
const generateArea = (d: Dungeon, a: Area, level: number) => {
  delete a.enemies;
  delete a.rewards;
  const combat = a.content.includes("combat");
  const loot =
    a.wild ||
    combat ||
    a.content.includes("hiddenTreasure") ||
    a.content.includes("foundFood");
  results.set(a, {
    ...(combat ? { combat: rollAreaCombat(d, a) } : {}),
    ...(loot ? { rewards: rollAreaRewards(d, a, level) } : {}),
  });
};

/** Mostra as informações da área na coluna da direita (#toc). */
const showArea = (d: Dungeon, a: Area, log = contentLogs.get(a) ?? "") => {
  const toc = document.getElementById("toc");
  if (!toc) return;

  const names = (refs?: Reference[]) =>
    refs?.length
      ? refs
          .map((r) => {
            if (r.id === "coins") return `Moedas: ${r.quantity} DO`;
            const title = Compendium.getTitle(Compendium.resolve(r)).trim();
            return r.quantity ? `${r.quantity}x ${title}` : title;
          })
          .join("\n")
      : "Nenhum";

  const hiddenText = a.content.flatMap((c) => {
    const i = hiddenContent(a).indexOf(c);
    const info = i >= 0 ? hiddenEntry(a, i) : undefined;
    const flavor = d.specialFlavors?.[c];
    return info
      ? [
          `**${Compendium.getTitle(info).trim()}:** ${Compendium.getFullDescription(info)}${flavor ? `\n*${flavor}*` : ""}`,
        ]
      : [];
  });

  const rows: [string, string][] = [
    ...(a.wild
      ? [["Selvagem", "Esta área é selvagem."] as [string, string]]
      : []),
    ["Descrição", a.path.desc],
    ["Caminhos", String(a.path.ways)],
    ["Conteúdo", a.content.map((c) => contentLabels[c]).join("\n")],
    ...(hiddenText.length
      ? [
          [
            "Conteúdo Escondido",
            `Desafio de Mente DIF ${d.diff + 1}\n${hiddenText.join("\n")}`,
          ] as [string, string],
        ]
      : []),
    ...a.content
      .filter(isEncounter)
      .map((key): [string, string] => [
        "Encontro",
        `${encounterName(d, key)}\n${d.encounters[key]?.extraFlavor ?? ""}`,
      ]),
    ["Inimigos", names(a.enemies)],
    ["Recompensas", names(a.rewards)],
  ];

  toc.hidden = false;
  toc.classList.add("area-info");
  ViewModule.renderTopics(
    toc,
    document.createElement("nav"), // sem TOC: o nav fica solto
    rows.map(([title, text], i) => ({
      id: `area-${a.id}-${i}`,
      title,
      body: ViewModule.parseText(text, Compendium.keywords),
    })),
  );

  const level = d.map.findIndex((floor) => floor.includes(a)) + 1;
  const saved = results.get(a) ?? {};
  results.set(a, saved);
  const output = document.createElement("div");
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "add-btn";
  btn.textContent = "Gerar Recompensas";
  if (saved.rewards) output.append(saved.rewards);
  btn.addEventListener("click", () => {
    saved.rewards = rollAreaRewards(d, a, level);
    showArea(d, a);
  });
  toc.append(btn, output);

  const input = document.createElement("input");
  input.type = "number";
  input.min = "1";
  input.value = String(players);
  input.addEventListener("change", () => {
    players = Math.max(1, Math.floor(Number(input.value)) || 1);
    input.value = String(players);
  });
  const label = document.createElement("label");
  label.append("Jogadores ", input);

  const combat = document.createElement("div");
  const combatBtn = document.createElement("button");
  combatBtn.type = "button";
  combatBtn.className = "add-btn";
  combatBtn.textContent = "Gerar Combate";
  if (saved.combat) combat.append(saved.combat);
  combatBtn.addEventListener("click", () => {
    saved.combat = rollAreaCombat(d, a);
    showArea(d, a);
  });
  toc.append(label, combatBtn, combat);

  const contentBtn = document.createElement("button");
  contentBtn.type = "button";
  contentBtn.className = "add-btn";
  contentBtn.textContent = "Gerar Conteúdo";
  contentBtn.addEventListener("click", () => {
    const log = rollContent(d, a);
    results.delete(a);
    delete a.enemies;
    delete a.rewards;
    showArea(d, a, log);
    const selected =
      document.querySelector<HTMLButtonElement>(".map-areas .active");
    if (selected) markArea(selected, a);
  });

  const contentLog = document.createElement("p");
  contentLog.className = "roll-log";
  contentLog.style.whiteSpace = "pre-wrap";
  contentLog.append(ViewModule.parseText(log, Compendium.keywords));
  toc.append(contentBtn, contentLog);
};

/** Converte um Info em tópico para o renderTopics. */
const toTopic = (info: Info, subTitle?: string) => ({
  id: info.id,
  title: Compendium.getTitle(info),
  body: ViewModule.parseText(
    Compendium.getFullDescription(info),
    Compendium.keywords,
  ),
  ...(subTitle ? { subTitle } : {}),
});

/** Monta os tópicos de informação de um covil. */
const dungeonTopics = (d: Dungeon) => [
  toTopic({
    id: `${d.id}-info`,
    type: "guideText",
    name: d.name,
    text: `${d.flavor ? `*${d.flavor}*\n\n` : ""}**Dificuldade:** ${d.diff}\n**Nível de Exploração:** ${d.exp}\n**Espreitar:** ${d.lurk ?? "Não definido"}`,
  }),
];

/** Bloco colapsável com título clicável. */
const collapsible = (title: string, body: Node) => {
  const det = document.createElement("details");
  const sum = document.createElement("summary");
  sum.className = "tab-btn";
  sum.textContent = title;
  det.append(sum, body);
  return det;
};

const clashTable = (clashes: Clash[]) =>
  ViewModule.renderTable(
    ["Confronto", "DIF", "Inimigos"],
    clashes.map((c) => [
      c.name,
      String(c.diff),
      Compendium.getFullDescription(c).replace(/\n/g, ", "),
    ]),
    Compendium.keywords,
  );

/** Tabela com o nome e a descrição de cada referência. */
const infoTable = (header: string, refs: Reference[]) =>
  ViewModule.renderTable(
    [header, "Descrição"],
    refs.map((r) => {
      const info = Compendium.resolve(r);
      return [
        Compendium.getTitle(info).trim(),
        Compendium.getFullDescription(info),
      ];
    }),
    Compendium.keywords,
  );

/** Menus do covil: `side` ao lado da descrição, `tables` abaixo dela. */
const dungeonExtras = (d: Dungeon) => {
  const group = (className: string, ...items: Node[]) => {
    const div = document.createElement("div");
    div.className = className;
    div.append(...items);
    return div;
  };

  const encounters = encounterTypes.map((key) => [
    contentLabels[key],
    encounterName(d, key),
    d.encounters[key]?.extraFlavor ?? "",
  ]);

  return {
    side: group(
      "dungeon-extras",
      collapsible("Recurso Único", infoTable("Recurso", [d.uniqueResource])),
      collapsible("Efeitos de Covil", infoTable("Efeito", d.effects)),
    ),
    tables: group(
      "dungeon-extras dungeon-tables",
      collapsible(
        "Encontros",
        ViewModule.renderTable(
          ["Tipo", "Encontro", "Descrição"],
          encounters,
          Compendium.keywords,
        ),
      ),
      collapsible("Confrontos", clashTable(d.enemyList)),
      collapsible("Confrontos Selvagens", clashTable(d.wildEnemyList)),
    ),
  };
};

const dungeonActions = (d: Dungeon) => {
  const actions = document.createElement("div");
  actions.className = "form-actions";
  const button = (text: string, onClick: (btn: HTMLButtonElement) => void) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "add-btn";
    btn.textContent = text;
    btn.addEventListener("click", () => onClick(btn));
    actions.append(btn);
  };

  const isDefault = Compendium.isDefaultDungeon(d.id);

  button("Salvar", async (btn) => {
    Compendium.saveDungeon(d);
    btn.textContent = "Salvo ✓";
    if (!isDefault) return;
    // Abre a aba da cópia criada, que é a última
    await DungeonModule.init();
    DungeonModule.selectSection(
      DungeonModule.content.length + Compendium.dungeons.length - 1,
    );
  });
  button("Exportar", () => {
    const blob = new Blob([JSON.stringify([d], null, 2)], {
      type: "application/json",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "dungeons.json";
    link.click();
    URL.revokeObjectURL(link.href);
  });
  if (!isDefault) {
    button("Deletar", () => {
      if (!confirm(`Deletar o covil ${d.name}?`)) return;
      Compendium.deleteDungeon(d.id);
      DungeonModule.init();
    });
    actions.lastElementChild?.classList.add("danger");
  }
  return actions;
};

export const DungeonModule = new SectionPage({
  partial: `${import.meta.env.BASE_URL}dungeon.html`,
  getSections: () => Compendium.dungeonSections,
  extraTabs: () =>
    Compendium.dungeons.map((d) => ({
      title: d.name,
      render: (box) => {
        box.replaceChildren();
        const info = document.createElement("div");
        info.className = "dungeon-info";
        const map = document.createElement("div");
        box.append(info, map);

        ViewModule.renderTopics(
          info,
          document.createElement("nav"),
          dungeonTopics(d),
        );
        const { side, tables } = dungeonExtras(d);
        info.querySelector(".topic")?.prepend(side);
        info.append(tables);
        ViewModule.renderDungeonMap(
          map,
          d.map,
          (a) => showArea(d, a),
          (indexes) => {
            const log: string[] = [];
            const floors = indexes.map((i) => generateFloor(d, i, log));
            showFloorLog(log);
            return floors;
          },
        );
        const actions = dungeonActions(d);
        actions.style.cssText = "justify-content:flex-end;padding:8px";
        box.prepend(actions);
      },
    })),
});
