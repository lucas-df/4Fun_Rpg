import { SectionPage } from "../pageBuilder/pageBuilder.js";
import { Compendium } from "../compendium/compendium.js";
import type {
  Form,
  Skill,
  Reference,
  Clash,
} from "../compendium/compendium.js";
import { ViewModule, ICONS } from "../view.js";

import type {
  Info,
  List,
  Section,
  SubSection,
  Species,
  CombatFunction,
} from "../compendium/compendium.js";

import type { Character } from "../compendium/compendium.js";

const buildCharacter = (): Character => {
  const ref = (id: string) => ({ id, type: "reference" as const });
  const num = (k: string) => Number(values[k]) || 0;
  return {
    id: Math.max(0, ...Compendium.characters.map((c) => c.id)) + 1,
    type: "player",
    name: values.charName ?? "",
    species: {
      ...ref(values.charSpecies ?? ""),
      ...(picks.charSpecies?.selection
        ? { selection: picks.charSpecies.selection }
        : {}),
    },
    function: ref(values.charFunction ?? ""),
    life: true,
    agility: num("charAgility"),
    resistance: num("charResistance"),
    wit: num("charWit"),
    spirit: num("charSpirit"),
    skills: (lists.charSkillList?.list ?? []).map((e) => ({
      ...ref(e.id),
      ...(e.type === "reference" && e.selection
        ? { selection: e.selection }
        : {}),
    })),
    items: (lists.charItemList?.list ?? []).map((e) =>
      qtyOf(e) > 1 ? { ...ref(e.id), quantity: qtyOf(e) } : ref(e.id),
    ),
  };
};

const downloadCharacter = () => {
  const blob = new Blob([JSON.stringify([buildCharacter()], null, 2)], {
    type: "application/json",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "characters.json";
  a.click();
  URL.revokeObjectURL(a.href);
};

/** Busca section, subSection ou list com o id dado, em qualquer profundidade da fonte. */
const findById = (src: Source, id: string): Source[] => {
  if (Array.isArray(src)) return src.flatMap((s) => findById(s, id));
  if (
    src.type !== "section" &&
    src.type !== "subSection" &&
    src.type !== "list"
  )
    return [];
  if (src.id === id) return [src];
  return src.list.flatMap((e) => findById(e as Source, id));
};

type Filter = { key: string; value: unknown };

type ListOpts = Pick<List, "id" | "name" | "headers" | "render"> & {
  type?: Info["type"];
  /** Ids de containers. Com "-" no início, exclui os elementos daquele container. */
  idFilter?: string | string[];
  /** Filtros key/value. Com value string iniciada em "-", exclui quem tem aquele valor. */
  filter?: Filter | Filter[];
};

/** Separa uma lista de strings em inclusões e exclusões (as que começam com "-"). */
const splitNeg = (list: string[]) => ({
  inc: list.filter((s) => !s.startsWith("-")),
  exc: list.filter((s) => s.startsWith("-")).map((s) => s.slice(1)),
});

/** Fonte e opções de cada lista padrão, para refazê-la com outro idFilter. */
const scopes: Record<string, { src: Source; opts: ListOpts }> = {};

/** Id, título e tipo de todo section, subSection e list dentro da fonte. */
const containers = (
  src: Source,
): { id: string; name: string; type: string }[] =>
  Array.isArray(src)
    ? src.flatMap(containers)
    : src.type === "section" || src.type === "subSection" || src.type === "list"
      ? [
          { id: src.id, name: src.name, type: src.type },
          ...src.list.flatMap((e) => containers(e as Source)),
        ]
      : [];

/** Prefixo visual por tipo de container no dropdown. */
const containerMark: Record<string, string> = {
  section: "",
  subSection: "- ",
  list: "[] ",
};

/** Filtros secundários por tipo de elemento: mostram só itens cuja `key` seja `value`. */
const typeFilters: Partial<
  Record<Info["type"], { label: string; key: string; value: unknown }[]>
> = {
  enemy: [
    { label: "Lacaios", key: "rank", value: "lackey" },
    { label: "Rivais", key: "rank", value: "rival" },
    { label: "Chefes", key: "rank", value: "boss" },
  ],
};

const matches = (e: List["list"][number], key: string, value: unknown) =>
  (Compendium.resolve(e) as Record<string, unknown>)[key] === value;

export const buildList = (src: Source, opts: ListOpts): List => {
  const { type, idFilter, filter, ...meta } = opts;
  const { inc, exc } = splitNeg([idFilter ?? []].flat());
  const filters = [filter ?? []].flat();
  // Guarda a fonte original (sem idFilter) para o dropdown refazer a lista.
  if (!idFilter) scopes[opts.id] = { src, opts };

  const scope = inc.length ? inc.flatMap((id) => findById(src, id)) : src;
  const excluded = new Set(exc.flatMap((id) => collect(findById(src, id))));

  const passes = (i: Info, f: Filter) => {
    const v = (i as Record<string, unknown>)[f.key];
    return typeof f.value === "string" && f.value.startsWith("-")
      ? String(v) !== f.value.slice(1)
      : v === f.value;
  };

  return {
    ...meta,
    type: "list",
    list: [...new Set(collect(scope))]
      .filter((i) => !excluded.has(i))
      .filter((i) => !type || i.type === type)
      .filter((i) => filters.every((f) => passes(i, f)))
      .map((i) => ({ id: i.id, type: "reference" as const })),
  };
};

const isItemList = (l: List) => scopes[l.id]?.opts.type === "item";

const qtyOf = (e: List["list"][number]) =>
  e.type === "reference" ? (e.quantity ?? 1) : 1;

export type Roll = { die?: number; sides?: number; ref: Reference };

/** Rola um dado com um lado por elemento da lista e retorna o resultado. */
export const rollList = (list: List): Roll | undefined => {
  const sides = list.list.length;
  const die = Math.floor(Math.random() * sides) + 1;
  const entry = list.list[die - 1];
  return entry && { die, sides, ref: { id: entry.id, type: "reference" } };
};

/** Seleciona o elemento pela DIF do covil, sem rolagem. */
const pickByDiff = (list: List, diff: number): Roll | undefined => {
  const entry = list.list[Math.min(diff, list.list.length) - 1];
  return entry && { ref: { id: entry.id, type: "reference" } };
};

/** Rola um d6 por vez, continuando no 6 até o limite de dados. */
const rollQty = (maxDice: number): number[] => {
  const dice: number[] = [];
  do {
    dice.push(Math.floor(Math.random() * 6) + 1);
  } while (dice.at(-1) === 6 && dice.length < maxDice);
  return dice;
};

export type Loot = {
  rolls: Roll[];
  qtyDice?: number[];
  multi?: Loot[];
  treasure?: { die: number; diff: number; value: number; coins: number };
  none?: boolean; // nenhum item
};

/** Busca uma list pelo id; uma subSection vira list com seus itens e referências. */
const findList = (id: string): List | undefined => {
  const list = Compendium.lists().find((l) => l.id === id);
  if (list) return list;

  const sub = Compendium.allSections
    .flatMap((s) => s.list)
    .find(
      (e): e is SubSection =>
        !Array.isArray(e) && e.type === "subSection" && e.id === id,
    );
  if (!sub) return;

  return {
    id: sub.id,
    type: "list",
    name: sub.name,
    headers: ["Nome"],
    render: ["name"],
    list: sub.list.flatMap((e) =>
      e.type === "item" || e.type === "reference" ? [e] : [],
    ),
  };
};

const valueLimits = [10, 25, 75, 200, 500];

/** Remove itens acima do limite da ordem; se nenhum couber, mantém os mais baratos. */
const limitByValue = (entries: List["list"], order: number) => {
  const max = valueLimits[Math.min(order, valueLimits.length - 1)]!;
  const valueOf = (e: List["list"][number]) => {
    const info = Compendium.resolve(e);
    return info.type === "item" ? info.value : undefined;
  };

  // Entradas sem valor (ex.: sublistas) são mantidas
  const allowed = entries.filter((e) => (valueOf(e) ?? 0) <= max);
  if (allowed.length) return allowed;

  const min = Math.min(...entries.map((e) => valueOf(e)!));
  return entries.filter((e) => valueOf(e) === min);
};

/** Rola as listas em sequência até chegar em um item que não seja uma lista. */
export const lootGen = (
  wild: boolean,
  level = 1,
  diff = 1,
  start = wild ? "naturalResources" : "LootTable",
  blocked = start,
  order = 0, // posição do achado no tesouro
): Loot => {
  const rolls: Roll[] = [];
  let quantityType: string | undefined;
  let list = findList(start);

  const qtyDice = (type?: string) => {
    const max = type === "d6 Explosivo" ? level : type === "d6" ? 1 : 0;
    return max ? rollQty(max) : undefined;
  };
  let byDiff = false;
  let byValue = false;
  while (list) {
    const entries = list.list.filter(
      (e) => ((e.type === "guideText" && e.reference) || e.id) !== blocked,
    );
    const options = {
      ...list,
      list: byValue ? limitByValue(entries, order) : entries,
    };
    const roll: Roll | undefined = byDiff
      ? pickByDiff(options, diff)
      : rollList(options);
    if (!roll) break;
    rolls.push(roll);

    const entry: List["list"][number] = entries.find(
      (e) => e.id === roll.ref.id,
    )!;
    // Casos especiais
    if (entry.id === "empty") return { rolls, none: true };
    if (entry.id === "wildLoot")
      return treasureGen(level, diff, blocked, rolls);
    // Define como a próxima lista será percorrida
    byDiff = "selectionType" in entry && entry.selectionType === "diff";
    // Vale também para as sublistas seguintes
    byValue ||= "selectionType" in entry && entry.selectionType === "value";
    // Vale apenas o primeiro quantityType do caminho
    if ("quantityType" in entry) quantityType ??= entry.quantityType;

    const next =
      entry.type === "guideText" && entry.reference
        ? entry.reference
        : entry.id;

    // multiroll: o dado da entrada é o número de rolagens na próxima lista
    if ("selectionType" in entry && entry.selectionType === "multiroll") {
      const dice = qtyDice(entry.quantityType) ?? [1];
      const times = dice.reduce((a, b) => a + b, 0);
      const multi = Array.from({ length: times }, (_, i) =>
        lootGen(wild, level, diff, next, blocked, i),
      );
      return { rolls, qtyDice: dice, multi };
    }
    list = findList(next);
  }

  const dice = qtyDice(quantityType);
  return dice ? { rolls, qtyDice: dice } : { rolls };
};

/** Converte o resultado em linhas de texto, recuando as rolagens múltiplas. */
const lootLines = ({ rolls, qtyDice, multi, treasure }: Loot): string[] => {
  const lines = rolls.map((r) => {
    const info = Compendium.resolve(r.ref);
    const value = info.type === "item" ? ` (${info.value} DO)` : "";
    const title = `${Compendium.getTitle(info).trim()}${value}`;
    return r.die ? `🎲 d${r.sides}: ${r.die} → ${title}` : `DIF → ${title}`;
  });

  if (treasure)
    lines.push(
      `🎲 Valor: d6: ${treasure.die} × DIF ${treasure.diff} × 50 = ${treasure.value} DO`,
    );
  else if (qtyDice) {
    const total = qtyDice.reduce((a, b) => a + b, 0);
    lines.push(
      `🎲 ${multi ? "Rolagens" : "Quantidade"}: ${qtyDice.join(" + ")} = ${total}`,
    );
  }

  multi?.forEach((m, i) =>
    lines.push("", `Achado ${i + 1}`, ...lootLines(m).map((l) => `    ${l}`)),
  );
  if (treasure?.coins) lines.push("", `Moedas: ${treasure.coins} DO`);
  return lines;
};

export type LootItem = { id: string; name: string; value: number; qty: number };

/** Reúne os itens finais do resultado, somando os repetidos. */
export const lootItems = (
  { rolls, qtyDice, multi, treasure, none }: Loot,
  items = new Map<string, LootItem>(),
): LootItem[] => {
  const add = (id: string, name: string, value: number, qty: number) => {
    const item = items.get(id) ?? { id, name, value, qty: 0 };
    item.qty += qty;
    items.set(id, item);
  };
  const ref = rolls.at(-1)?.ref;

  if (multi) multi.forEach((m) => lootItems(m, items));
  else if (ref && !none) {
    const info = Compendium.resolve(ref);
    add(
      ref.id,
      Compendium.getTitle(info),
      info.type === "item" ? info.value : 0,
      qtyDice?.reduce((a, b) => a + b, 0) ?? 1,
    );
  }
  if (treasure?.coins) add("coins", "Moedas", 1, treasure.coins);
  return [...items.values()];
};

/** Processo completo de Achados: valor, rolagens na tabela e moedas restantes. */
const treasureGen = (
  level: number,
  diff: number,
  blocked = "LootTable",
  rolls: Roll[] = [],
): Loot => {
  const die = Math.floor(Math.random() * 6) + 1;
  const value = die * diff * 50;
  const multi = Array.from({ length: Math.floor(value / 100) }, (_, i) =>
    lootGen(false, level, diff, "LootTable", blocked, i),
  );
  const spent = lootItems({ rolls: [], multi }).reduce(
    (sum, i) => sum + i.value * i.qty,
    0,
  );
  const coins = Math.max(0, value - spent);
  return { rolls, multi, treasure: { die, diff, value, coins } };
};

/** Rola as recompensas e devolve o bloco com as rolagens e a tabela de itens. */
export const rollRewards = (
  wild: boolean,
  level: number,
  diff: number,
  unique?: Reference,
  content: string[] = ["combat"],
  onItems?: (items: LootItem[]) => void,
): Node => {
  // Selvagem: recursos naturais. Explorada: achados apenas com combate.
  const loots = wild
    ? [lootGen(true, level, diff)]
    : content.includes("combat")
      ? [treasureGen(level, diff)]
      : [];
  // Tesouro Escondido: uma rolagem adicional de Achados
  if (content.includes("hiddenTreasure")) loots.push(treasureGen(level, diff));

  const bonus = wild && content.includes("extraResources") ? 3 : 1;
  const merged = new Map<string, LootItem>();
  const lines = loots.flatMap((loot) => {
    // Achados (com `treasure`) não são recursos naturais
    const mult = loot.treasure ? 1 : bonus;
    for (const item of lootItems(loot)) {
      const found = merged.get(item.id) ?? { ...item, qty: 0 };
      found.qty += item.qty * mult;
      merged.set(item.id, found);
    }
    return [
      ...lootLines(loot),
      ...(mult > 1 ? [`Recursos Naturais x${mult}`] : []),
      "",
    ];
  });

  // Suprimentos: d6 Rações e d6 Águas, em rolagens separadas
  if (content.includes("foundFood")) {
    for (const id of ["rations", "bottledWater"]) {
      const info = Compendium.resolve({ id, type: "reference" });
      if (info.type !== "item") continue;
      const qty = Math.floor(Math.random() * 6) + 1;
      const found = merged.get(id) ?? {
        id,
        name: info.name,
        value: info.value,
        qty: 0,
      };
      found.qty += qty;
      merged.set(id, found);
      lines.push(`🎲 ${info.name}: d6 = ${qty}`);
    }
  }

  const items = [...merged.values()].map((i) => {
    if (i.id !== "uniqueResource" || !unique) return i;
    const info = Compendium.resolve(unique);
    return info.type === "item"
      ? { ...i, id: info.id, name: info.name, value: info.value }
      : i;
  });
  onItems?.(items);
  const total = items.reduce((sum, i) => sum + i.value * i.qty, 0);

  const result = document.createElement("p");
  result.className = "roll-log";
  result.style.whiteSpace = "pre-wrap";
  result.textContent = lines.join("\n").trim() || "Nenhum";

  const wrap = document.createElement("div");
  wrap.append(
    result,
    `Total: ${total} DO`,
    ViewModule.renderTable(
      ["Qtd.", "Item", "Valor"],
      items.map((i) => [
        i.id === "coins" ? "" : `${i.qty}x`,
        `[[${i.id}:${i.name}]]`,
        i.value ? `${i.value * i.qty} DO` : "—",
      ]),
      Compendium.keywords,
    ),
  );
  return wrap;
};

/** Bloco de teste do processo padrão de tesouro. */
const lootRoller = () => {
  const wild = document.createElement("input");
  wild.type = "checkbox";
  const label = document.createElement("label");
  label.append(wild, " Selvagem ");

  const numberInput = (name: string) => {
    const input = document.createElement("input");
    input.type = "number";
    input.min = input.value = "1";
    input.setAttribute("aria-label", name);
    return input;
  };
  const level = numberInput("Nível");
  const diff = numberInput("DIF");

  const output = document.createElement("div");

  const btn = iconBtn("Rerolar", "Rerolar", () => {
    const lv = Math.max(1, Number(level.value) || 1);
    const df = Math.max(1, Number(diff.value) || 1);
    output.replaceChildren(rollRewards(wild.checked, lv, df));
  });

  const wrap = document.createElement("div");
  wrap.append(label, "Nível ", level, " DIF ", diff, " ", btn, output);
  return wrap;
};

const listDefs: Record<string, ListOpts & { src: () => Source }> = {
  allEnemiesList: {
    id: "allEnemiesList",
    name: "Inimigos",
    headers: ["Nome", "DIF", "⚔", "⛨"],
    render: ["name", "diff", "attack", "defense"],
    type: "enemy",
    src: () => Compendium.enemySections,
  },
  allSkillsList: {
    id: "allSkillsList",
    name: "Habilidades",
    headers: ["Nome"],
    render: ["skillName"],
    type: "skill",
    idFilter: "-basicSkills",
    src: () => Compendium.skillSections,
  },
  allItemsList: {
    id: "allItemsList",
    name: "Itens",
    headers: ["Nome", "Valor"],
    render: ["name", "value"],
    type: "item",
    src: () => Compendium.shopSections,
  },
  bossList: {
    id: "bossList",
    name: "Chefes",
    headers: ["Nome", "DIF"],
    render: ["name", "diff"],
    type: "enemy",
    filter: { key: "rank", value: "boss" },
    src: () => Compendium.enemySections,
  },
  speciesList: {
    id: "speciesList",
    name: "Espécies",
    headers: ["Espécie", "Habilidade"],
    render: ["name", "skillName"],
    type: "species",
    src: () => Compendium.skillSections,
  },
  functionList: {
    id: "functionList",
    name: "Funções",
    headers: ["Função"],
    render: ["name"],
    type: "function",
    idFilter: "-expansions",
    src: () => Compendium.skillSections,
  },
  expansionList: {
    id: "expansionList",
    name: "Funções",
    headers: ["Função"],
    render: ["name"],
    type: "function",
    idFilter: "expansions",
    src: () => Compendium.skillSections,
  },
  allEffectsList: {
    id: "allEffectsList",
    name: "Efeitos de Covil",
    headers: ["Nome"],
    render: ["skillName"],
    type: "skill",
    src: () =>
      Compendium.dungeonSections.filter((s) => s.id === "dungeonEffects"),
  },
  enemyEncountersList: {
    id: "enemyEncountersList",
    name: "Encontro de Inimigo",
    headers: ["Nome", "DIF"],
    render: ["name", "diff"],
    type: "enemy",
    filter: { key: "rank", value: "hazard" },
    src: () => Compendium.enemySections,
  },
  terrainEncountersList: {
    id: "terrainEncountersList",
    name: "Perigo da Vegetação ou Terreno",
    headers: ["Nome", "DIF"],
    render: ["name", "diff"],
    type: "enemy",
    idFilter: "terrainEncounters",
    src: () => Compendium.dungeonSections,
  },
  obstacleEncountersList: {
    id: "obstacleEncountersList",
    name: "Obstáculo ou Passagem Impedida",
    headers: ["Nome", "DIF"],
    render: ["name", "diff"],
    type: "enemy",
    idFilter: "obstacleEncounters",
    src: () => Compendium.dungeonSections,
  },
  trapEncountersList: {
    id: "trapEncountersList",
    name: "Armadilha ou Emboscada",
    headers: ["Nome", "DIF"],
    render: ["name", "diff"],
    type: "enemy",
    idFilter: "trapEncounters",
    src: () => Compendium.dungeonSections,
  },
  uniqueHazardsList: {
    id: "uniqueHazardsList",
    name: "Encontro Especial de Covil",
    headers: ["Nome", "DIF"],
    render: ["name", "diff"],
    type: "enemy",
    idFilter: "uniqueHazards",
    src: () => Compendium.dungeonSections,
  },
  uniqueResourcesList: {
    id: "uniqueResourcesList",
    name: "Recursos Únicos de Covil",
    headers: ["Nome", "Valor"],
    render: ["name", "value"],
    type: "item",
    idFilter: "uniqueResources",
    src: () => Compendium.dungeonSections,
  },
};

export const GeneratorLists: Record<string, List> = {};

export const initGeneratorLists = () => {
  for (const [key, { src, ...opts }] of Object.entries(listDefs)) {
    const source = src();
    GeneratorLists[key] = buildList(source, opts);
    scopes[opts.id] = { src: source, opts };
  }
};

type Source = Section | SubSection | List | Info | Source[];
/** Achata qualquer fonte em Info. Referências são resolvidas pelo Compendium. */
const collect = (src: Source): Info[] =>
  Array.isArray(src)
    ? src.flatMap(collect)
    : src.type === "section" || src.type === "subSection" || src.type === "list"
      ? Compendium.flatten(src.list)
      : [src];

/** Valores preenchidos, por id do campo. */
const values: Record<string, string> = {};

const picks: Record<string, Reference> = {};

/** Lista pela chave de GeneratorLists ou por "options:<id>" (options de uma skill, item ou inimigo). */
const sourceList = (source = ""): List | undefined => {
  if (!source.startsWith("options:")) return GeneratorLists[source];
  const owner = Compendium.resolve({
    id: source.slice("options:".length),
    type: "reference",
  });
  return Compendium.listFromOptions(owner, {
    id: source,
    name: Compendium.getTitle(owner),
    headers: ["Nome", "Nome", "Nome", "Qtd."],
    render: ["name", "skillName", "title", "quantity"],
  });
};

/** Confrontos escolhidos, por id do campo. */
const clashes: Record<string, Clash[]> = {};

const clashDiff = (draftId: string) => Number(values[`${draftId}-diff`]) || 1;

const inRange = (e: List["list"][number], diff: number) => {
  const info = Compendium.resolve(e);
  return info.type === "enemy" && Math.abs(info.diff - diff) <= 1;
};

/** Painel lateral com as abas de montagem e de confrontos prontos. */
const showClashPanel = (
  f: Form,
  source: List,
  premade: Clash[],
  refresh: () => void,
  tab: "Inimigos" | "Prontos" = "Inimigos",
) => {
  const draftId = `${f.id}-draft`;

  const fields = document.createElement("div");
  fields.className = "form-row";

  if (tab === "Inimigos") {
    showMulti(source, { ...f, id: draftId }, refresh, (e) =>
      inRange(e, clashDiff(draftId)),
    );

    const name = document.createElement("input");
    name.id = `${draftId}-name`;
    name.placeholder = "Nome do confronto";
    name.value = values[draftId] ?? "";
    name.addEventListener("input", () => (values[draftId] = name.value));

    const diff = document.createElement("input");
    diff.type = "number";
    diff.min = "1";
    diff.value = String(clashDiff(draftId));
    diff.addEventListener("change", () => {
      values[`${draftId}-diff`] = diff.value;
      const draft = lists[draftId]!;
      draft.list = draft.list.filter((e) => inRange(e, clashDiff(draftId)));
      refresh();
      showClashPanel(f, source, premade, refresh);
    });

    const label = document.createElement("label");
    label.append("DIF do confronto", diff);
    fields.append(name, label);
  } else {
    const select = document.createElement("select");
    select.add(new Option("—", ""));
    premade.forEach((c) => select.add(new Option(c.name, c.id)));

    const preview = document.createElement("div");
    select.addEventListener("change", () => {
      preview.replaceChildren();
      const clash = premade.find((c) => c.id === select.value);
      if (!clash) return;

      const table = listTable(
        {
          id: clash.id,
          type: "list",
          name: clash.name,
          headers: ["Nome", "DIF"],
          render: ["name", "diff"],
          list: clash.enemies,
        },
        () => null,
      );
      const add = iconBtn("+", "Adicionar confronto", () => {
        const chosen = (clashes[f.id] ??= []);
        if (!chosen.some((c) => c.id === clash.id)) chosen.push(clash);
        refresh();
      });
      preview.append(table, add);
    });

    const body = document.createElement("div");
    body.append(select, preview);
    openPanel(draftId, f.name, body);
  }

  const tabs = document.createElement("div");
  tabs.className = "panel-tabs";
  (["Inimigos", "Prontos"] as const).forEach((t) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = t === tab ? "tab-btn active" : "tab-btn";
    btn.textContent = t;
    btn.addEventListener("click", () =>
      showClashPanel(f, source, premade, refresh, t),
    );
    tabs.append(btn);
  });
  document.querySelector("#toc .topic")?.prepend(tabs, fields);
};

const clashField = (f: Form): Node => {
  const chosen = (clashes[f.id] ??= []);
  const draftId = `${f.id}-draft`;
  const source = GeneratorLists[f.source ?? ""]!;
  const premade = Compendium.flatten(
    Compendium.dungeonSections.flatMap((s) => s.list),
  ).filter((i): i is Clash => i.type === "clash");

  const wrap = document.createElement("div");
  wrap.className = "multi-field";

  const draw = () => {
    const draft = (lists[draftId] ??= {
      ...source,
      id: draftId,
      headers: ["Nome", "DIF"],
      render: ["name", "diff"],
      list: [],
    });

    const create = iconBtn("Criar", "Criar confronto", () => {
      const enemies = draft.list.filter(
        (e): e is Reference => e.type === "reference",
      );
      if (!enemies.length) return;
      chosen.push({
        id: `${f.id}-${Date.now()}`,
        type: "clash",
        name: values[draftId] || "Confronto",
        enemies,
        diff: clashDiff(draftId),
      });
      draft.list.length = 0;
      delete values[draftId];
      const input = document.getElementById(`${draftId}-name`);
      if (input instanceof HTMLInputElement) input.value = "";
      draw();
    });

    const rows = chosen.map((c, i) => {
      const row = document.createElement("div");
      row.append(
        `${c.name} (DIF ${c.diff}): `,
        ViewModule.parseText(
          Compendium.getFullDescription(c).replace(/\n/g, ", "),
          Compendium.keywords,
        ),
        iconBtn("✕", "Remover", () => {
          chosen.splice(i, 1);
          draw();
        }),
      );
      return row;
    });

    wrap.replaceChildren(
      iconBtn("⌕", "Escolher inimigos", () =>
        showClashPanel(f, source, premade, draw),
      ),
      ...(draft.list.length ? [listTable(draft, () => null), create] : []),
      ...rows,
    );
  };
  draw();
  return wrap;
};

/** Cria o campo (input ou select) e guarda o valor. Em select, o valor é o id. */
const renderField = (f: Form): Node => {
  if (f.input === "clash") return clashField(f);

  if (f.input === "enum") {
    const select = document.createElement("select");
    select.id = `field-${f.id}`;
    select.add(new Option("—", ""));
    f.choices?.forEach((c) => select.add(new Option(c, c)));
    select.value = values[f.id] ?? "";
    select.addEventListener("change", () => {
      values[f.id] = select.value;
    });
    return select;
  }

  if (f.input === "multiselect") {
    const source = GeneratorLists[f.source ?? ""];
    const wrap = document.createElement("div");
    wrap.className = "multi-field";
    const summary = document.createElement("div");

    const refresh = () => {
      const chosen = lists[f.id]?.list ?? [];
      summary.replaceChildren();
      if (!chosen.length) return;

      const clear = iconBtn("Limpar", "Limpar", () => {
        chosen.length = 0;
        refresh();
      });

      if (source && isItemList(source)) {
        const cart = document.createElement("div");
        cart.className = "cart";
        const items = chosen.flatMap((e) => {
          const info = Compendium.resolve(e);
          return info.type === "item"
            ? [
                {
                  id: info.id,
                  name: info.name,
                  value: info.value,
                  qty: qtyOf(e),
                },
              ]
            : [];
        });
        ViewModule.renderCart(cart, items, Compendium.keywords, (i) => {
          const idx = chosen.findIndex((e) => e.id === items[i]!.id);
          const e = chosen[idx];
          if (e?.type === "reference" && qtyOf(e) > 1)
            e.quantity = qtyOf(e) - 1;
          else chosen.splice(idx, 1);
          refresh();
        });
        summary.append(cart, clear);
        return;
      }

      const sub: List = { ...(lists[f.id] as List), list: chosen };
      summary.append(
        listTable(
          sub,
          (id) =>
            iconBtn("✕", "Remover", () => {
              const i = chosen.findIndex((e) => e.id === id);
              if (i >= 0) chosen.splice(i, 1);
              refresh();
            }),
          {
            header: "Escolha",
            cell: (e) =>
              e.type === "reference" ? selectionCell(e, refresh) : null,
          },
        ),
        clear,
      );
    };
    refresh();

    wrap.append(
      iconBtn("⌕", "Ver lista", () => source && showMulti(source, f, refresh)),
      summary,
    );
    return wrap;
  }

  if (f.input === "select") {
    const list = sourceList(f.source);
    const select = document.createElement("select");
    select.id = `field-${f.id}`;
    select.add(new Option("—", ""));
    for (const entry of list?.list ?? []) {
      const info = Compendium.resolve(entry);
      select.add(new Option(Compendium.getTitle(info), info.id));
    }
    select.value = values[f.id] ?? "";
    const slot = document.createElement("div");
    slot.className = "select-slot";
    const drawSlot = () => {
      slot.replaceChildren();
      if (!select.value) {
        delete picks[f.id];
        return;
      }
      if (picks[f.id]?.id !== select.value)
        picks[f.id] = { id: select.value, type: "reference" };
      const cell = selectionCell(picks[f.id]!, drawSlot);
      if (cell) slot.append(cell);
    };
    select.addEventListener("change", () => {
      values[f.id] = select.value;
      drawSlot();
    });
    drawSlot();

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "add-btn";
    btn.innerHTML = ICONS["⌕"]!;
    btn.setAttribute("aria-label", "Ver lista");
    btn.addEventListener("click", () => list && showList(list, select, f.id));

    const wrap = document.createElement("div");
    wrap.className = "select-field";
    wrap.append(select, btn, slot);
    return wrap;
  }

  const input = document.createElement("input");
  input.type = f.input ?? "text";
  input.id = `field-${f.id}`;

  if (f.input === "number") {
    if (f.min !== undefined) input.min = String(f.min);
    if (f.max !== undefined) input.max = String(f.max);
    if (f.default !== undefined) values[f.id] ??= String(f.default);
  }

  input.value = values[f.id] ?? "";
  input.addEventListener("input", () => {
    values[f.id] = input.value;
  });
  if (f.input === "number") {
    // Ao sair do campo, limita o valor ao intervalo
    input.addEventListener("change", () => {
      const n = Math.min(
        f.max ?? Infinity,
        Math.max(f.min ?? -Infinity, Number(input.value) || f.min || 0),
      );
      input.value = values[f.id] = String(n);
    });
  }
  return input;
};

export const GeneratorModule = new SectionPage({
  partial: `${import.meta.env.BASE_URL}generator.html`,
  getSections: () => {
    initGeneratorLists();
    return Compendium.generatorSections;
  },
  renderForm: renderField,
  onRender: (box) => {
    const toc = document.getElementById("toc");
    if (toc) {
      toc.replaceChildren();
      toc.classList.add("area-info");
      toc.hidden = true;
    }
    if (GeneratorModule.selected.id === "characterGenerator") {
      const save = iconBtn("Salvar personagem", "Salvar", () => {
        Compendium.saveCharacter(buildCharacter());
        save.textContent = "Salvo ✓";
      });
      const btn = iconBtn("Exportar .json", "Exportar", downloadCharacter);

      const actions = document.createElement("div");
      actions.className = "form-actions";
      actions.append(save, btn);
      box.append(actions);
    }
    if (GeneratorModule.selected.id === "lootGenerator")
      box.append(lootRoller());
  },
});

/** Mostra a lista na coluna da direita (#toc), com um botão por linha que seleciona o item no select. */
const showList = (list: List, select: HTMLSelectElement, field: string) =>
  openFiltered(list, (visible) =>
    listTable(visible, (id) =>
      iconBtn("+", "Selecionar", () => {
        select.value = id;
        select.dispatchEvent(new Event("change"));
      }),
    ),
  );

const showMulti = (
  source: List,
  f: Form,
  refresh: () => void,
  keep: (e: List["list"][number]) => boolean = () => true,
) => {
  const chosen = (lists[f.id] ??= { ...source, id: f.id, list: [] });
  const add = (id: string) => {
    const found = chosen.list.find((e) => e.id === id);
    if (!found) chosen.list.push({ id, type: "reference" });
    else if (found.type === "reference" && isItemList(source))
      found.quantity = qtyOf(found) + 1;
    refresh();
  };

  openFiltered(source, (all_) => {
    const visible = { ...all_, list: all_.list.filter(keep) };
    const body = document.createElement("div");
    const all = document.createElement("button");
    all.type = "button";
    all.className = "add-btn";
    all.textContent = "Adicionar todos";
    all.addEventListener("click", () => visible.list.forEach((e) => add(e.id)));
    body.append(
      ...(isItemList(source) ? [] : [all]),
      listTable(visible, (id) => iconBtn("+", "Adicionar", () => add(id))),
    );
    return body;
  });
};
/** Sublistas escolhidas nos campos multiselect, por id do campo. */
const lists: Record<string, List> = {};

/** Tabela da lista com uma coluna de botões; `action` cria o botão de cada linha. */
const listTable = (
  list: List,
  action: (id: string) => HTMLButtonElement | null,
  extra?: { header: string; cell: (e: List["list"][number]) => Node | null },
) => {
  const table = Compendium.toGuideTable(list);
  const body = ViewModule.renderTable(
    ["", ...table.headers],
    table.content.map((row) => ["", ...row]),
    Compendium.keywords,
  );
  body.tBodies[0]?.querySelectorAll("tr").forEach((tr, i) => {
    const id = list.list[i]?.id;
    const btn = id ? action(id) : null;
    if (btn) tr.cells[0]?.append(btn);
  });
  if (extra) {
    const cells = list.list.map((e) => extra.cell(e));
    if (cells.some(Boolean)) {
      const th = document.createElement("th");
      th.textContent = extra.header;
      body.tHead?.rows[0]?.append(th);
      body.tBodies[0]?.querySelectorAll("tr").forEach((tr, i) => {
        tr.insertCell().append(cells[i] ?? "");
      });
    }
  }
  return body;
};

const iconBtn = (text: string, label: string, onClick: () => void) => {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "add-btn";
  if (ICONS[text]) btn.innerHTML = ICONS[text];
  else btn.textContent = text;
  btn.setAttribute("aria-label", label);
  btn.addEventListener("click", onClick);
  return btn;
};

const openPanel = (id: string, title: string, body: Node) => {
  const toc = document.getElementById("toc");
  if (!toc) return;
  toc.hidden = false;
  toc.classList.add("list-panel");
  ViewModule.renderTopics(toc, document.createElement("nav"), [
    { id: `list-${id}`, title, body },
  ]);
};

/** Abre o painel com um dropdown de filtro acima do conteúdo. */
const openFiltered = (list: List, render: (visible: List) => Node) => {
  const scope = scopes[list.id];
  const orig = splitNeg([scope?.opts.idFilter ?? []].flat());
  const ids = (id: string) =>
    scope ? containers(findById(scope.src, id)).map((c) => c.id) : [];
  const allowed = orig.inc.length ? new Set(orig.inc.flatMap(ids)) : undefined;
  const blocked = new Set(orig.exc.flatMap(ids));
  const scoped = (id: string) =>
    buildList(scope!.src, {
      ...scope!.opts,
      idFilter: [id, ...orig.exc.map((e) => `-${e}`)],
    });
  const body = document.createElement("div");
  const content = document.createElement("div");
  let idFilter: string | undefined;
  let extra: { key: string; value: unknown } | undefined;

  const show = () => {
    let visible = scope && idFilter ? scoped(idFilter) : list;
    if (extra) {
      const { key, value } = extra;
      visible = {
        ...visible,
        list: visible.list.filter((e) => matches(e, key, value)),
      };
    }
    content.replaceChildren(render(visible));
  };

  const keyOf = (l: List) =>
    l.list
      .map((e) => e.id)
      .sort()
      .join("|");
  const seen = new Set([keyOf(list)]);

  const options = scope
    ? [...new Map(containers(scope.src).map((c) => [c.id, c])).values()].filter(
        (c) => {
          if ((allowed && !allowed.has(c.id)) || blocked.has(c.id))
            return false;
          const key = keyOf(scoped(c.id));
          if (!key || seen.has(key)) return false;
          seen.add(key);
          return true;
        },
      )
    : [];
  if (options.length) {
    const sel = document.createElement("select");
    sel.add(new Option("Todos", ""));
    options.forEach((c) =>
      sel.add(
        new Option((containerMark[c.type] ?? "") + (c.name || c.id), c.id),
      ),
    );
    sel.addEventListener("change", () => {
      idFilter = sel.value || undefined;
      show();
    });

    body.append(sel);
  }

  // Filtros secundários do tipo da lista; só os que têm ao menos um item.
  const extras = (typeFilters[scope?.opts.type as Info["type"]] ?? []).filter(
    (f) => list.list.some((e) => matches(e, f.key, f.value)),
  );
  if (extras.length) {
    const sel = document.createElement("select");
    sel.add(new Option("Todos", ""));
    extras.forEach((f, i) => sel.add(new Option(f.label, String(i))));
    sel.addEventListener("change", () => {
      extra = sel.value ? extras[Number(sel.value)] : undefined;
      show();
    });
    body.append(sel);
  }

  body.append(content);
  show();
  openPanel(list.id, list.name, body);
};

/** Controle de seleção de uma habilidade escolhida: dropdown (escolha única) ou botão que abre as opções no painel (múltipla). */
export const selectionCell = (
  entry: Reference,
  refresh: () => void,
): Node | null => {
  const info = Compendium.resolve({ id: entry.id, type: "reference" });
  if (
    info.type !== "skill" &&
    info.type !== "species" &&
    info.type !== "function"
  )
    return null;
  const groups = getChoices(info);
  if (!groups.length) return null;

  const max = info.select?.max ?? 1;
  const current = () => [entry.selection ?? []].flat();
  const save = (ids: string[]) => {
    if (!ids.length) delete entry.selection;
    else entry.selection = ids.length === 1 ? ids[0]! : ids;
  };

  const wrap = document.createElement("div");
  for (const g of groups) {
    if (max <= 1) {
      const sel = document.createElement("select");
      sel.add(new Option("—", ""));
      g.forEach((o) => sel.add(new Option(o.label, o.id)));
      sel.value = g.find((o) => current().includes(o.id))?.id ?? "";
      sel.addEventListener("change", () => {
        const others = current().filter((id) => !g.some((o) => o.id === id));
        save(sel.value ? [...others, sel.value] : others);
      });
      wrap.append(sel);
      continue;
    }

    const open = () => {
      const body = document.createElement("div");
      const draw = () => {
        const ids = current();
        const table = ViewModule.renderTable(
          ["", `Nome (${ids.length}/${max})`],
          g.map((o) => ["", o.label]),
          Compendium.keywords,
        );
        table.tBodies[0]?.querySelectorAll("tr").forEach((tr, i) => {
          const o = g[i]!;
          const on = ids.includes(o.id);
          tr.cells[0]?.append(
            iconBtn(on ? "✓" : "+", on ? "Remover" : "Selecionar", () => {
              if (on) save(ids.filter((id) => id !== o.id));
              else if (ids.length < max) save([...ids, o.id]);
              draw();
              refresh();
            }),
          );
        });
        body.replaceChildren(table);
      };
      draw();
      openPanel(`choice-${entry.id}`, info.skillName ?? entry.id, body);
    };

    const chosen = g.filter((o) => current().includes(o.id));
    const label = document.createElement("span");
    label.textContent = chosen.map((o) => o.label).join(", ");
    wrap.append(iconBtn("⌕", "Escolher", open), label);
  }
  return wrap;
};

/** Abre no painel a mesma lista de habilidades ou itens do criador. */
export const showPicker = (
  key: "allSkillsList" | "allItemsList",
  onAdd: (id: string) => void,
) => {
  initGeneratorLists();
  openFiltered(GeneratorLists[key]!, (visible) =>
    listTable(visible, (id) => iconBtn("+", "Adicionar", () => onAdd(id))),
  );
};

export const getChoices = (
  skill: Skill | Species | CombatFunction,
  parent?: Info,
): { id: string; label: string }[][] => {
  if (!skill.select) return [];
  const { type, idFilter, filter } = skill.select;

  if (type === "parent" || type === "self")
    return [
      Compendium.choicesOf(type === "self" ? skill : parent).map((g) => ({
        id: g[0]!.id,
        label: g
          .map((o) => Compendium.getTitle(Compendium.resolve(o)))
          .join(" + "),
      })),
    ];
  const sources = {
    skill: Compendium.skillSections,
    item: Compendium.shopSections,
    enemy: Compendium.enemySections,
    option: Compendium.allSections,
    guideText: Compendium.allSections,
  };

  return [idFilter].flat().map((f) =>
    buildList(sources[type], {
      id: `choice-${skill.id}`,
      name: skill.skillName ?? "",
      headers: ["Nome"],
      render: [
        type === "skill"
          ? "skillName"
          : type === "guideText"
            ? "title"
            : "name",
      ],
      type,
      ...(f ? { idFilter: f } : {}),
      ...(filter ? { filter } : {}),
    })
      .list.filter((e) => e.id !== skill.id)
      .map((e) => {
        const info = Compendium.resolve(e);
        return { id: info.id, label: Compendium.getTitle(info) };
      }),
  );
};
