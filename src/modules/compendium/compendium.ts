import { z } from "zod";

const formSchema = z.object({
  id: z.string(),
  type: z.literal("form"),
  name: z.string(),
  input: z
    .enum(["text", "number", "select", "multiselect", "enum", "clash"])
    .optional(),
  choices: z.array(z.string()).optional(), // opções do input "enum"
  source: z.string().optional(), // chave de GeneratorLists
  min: z.number().optional(),
  max: z.number().optional(),
  default: z.number().optional(), // valor inicial de inputs numéricos
});

const formRowSchema = z.array(formSchema);

const tagNameSchema = z.enum([
  "action",
  "reaction",
  "fabricate",
  "plus",
  "rest",
  "round",
  "uses",
  "consumable",
  "resource",
  "magic",
  "select",
  "requirement",
  "rollAgi",
  "rollRes",
  "rollWit",
  "rollSpi",
  "freeAction",
  "explodeDie",
  "2xCrit",
  "extraDice",
]);

const tagSchema = z.union([
  tagNameSchema,
  z.object({
    tag: tagNameSchema,
    applyTo: z.union([z.number(), z.array(z.number())]).optional(),
  }),
]);

const tagLabels: Partial<Record<z.infer<typeof tagNameSchema>, string>> = {
  action: "[ [[actionTag:Ação]] ]",
  reaction: "[ [[reactionTag:Reação]] ]",
  plus: "[ [[plusTag:+]] ]",
  fabricate: "[ [[fabricateTag:Fabricar]] ]",
  rest: "[ [[restTag:1/Descanso]] ]",
  round: "[ [[roundTag:1/Rodada]] ]",
};

export type Form = Extract<Info, { type: "form" }>;

const skillSelectSchema = z.object({
  type: z.enum(["skill", "item", "enemy", "guideText", "parent", "self"]), // o que pode ser escolhido
  idFilter: z.union([z.string(), z.array(z.string())]).optional(),
  min: z.number().optional(),
  max: z.number().optional(), // section, subSection ou list
  filter: z
    .object({
      key: z.string(),
      value: z.union([z.string(), z.number(), z.boolean()]),
    })
    .optional(),
  effects: z.array(z.string()).optional(), // texto final, com {campo}
  name: z.string().optional(),
});

const plusSchema = z.object({
  id: z.string(),
  extraEffect: z.array(z.string()),
  extraTags: z.array(tagSchema).optional(),
});

export type Skill = Extract<Info, { type: "skill" }>;

export type Species = Extract<Info, { type: "species" }>;

const simpleSkillSchema = z.object({
  skillName: z.string().optional(),
  effects: z.array(z.string()),
  tags: z.array(tagSchema).optional(),
});

const arcaneLevelSchema = z.object({
  name: z.string(),
  effects: z.array(z.string()),
  plus: plusSchema.optional(),
});

const guideSchema = z.object({
  id: z.string(),
  type: z.literal("guideText"),
  name: z.string(),
  text: z.union([z.string(), z.array(z.string())]),
  icon: z.string().optional(),
  color: z.string().optional(),
  img: z.string().optional(),
  tags: z.array(tagSchema).optional(),
  reference: z.string().optional(),
  quantity: z.number().optional(),
  quantityType: z.string().optional(),
  selectionType: z.string().optional(),
});

const guideTableSchema = z.object({
  id: z.string(),
  type: z.literal("guideTable"),
  name: z.string(),
  text: z.string().optional(),
  headers: z.array(z.string()),
  content: z.array(z.array(z.string())),
  inline: z.boolean().optional(),
});

export type GuideTable = Extract<Info, { type: "guideTable" }>;

const referenceSchema = z.object({
  id: z.string(), // id do objeto referenciado
  type: z.literal("reference"),
  quantity: z.number().optional(),
  quantityType: z.string().optional(),
  selectionType: z.string().optional(),
  selection: z.union([z.string(), z.array(z.string())]).optional(), // qual opção foi selecionada
  plus: z.array(z.string()).optional(), // ids dos plus adquirido
  level: z.number().optional(), // nível adquirido do arcano
  weight: z.number().optional(), // se estiver numa lista, indica o peso da rolagem
  optionsTable: z.boolean().optional(),
});

const optionEntry = z.union([guideSchema, referenceSchema]);

type OptionEntry = z.infer<typeof optionEntry>;

const optionsField = z
  .array(z.union([optionEntry, z.array(optionEntry)]))
  .optional();

const skillSchema = z.object({
  id: z.string(),
  type: z.literal("skill"),
  flavor: z.string().optional(),
  skillName: z.string().optional(),
  effects: z.array(z.string()),
  select: skillSelectSchema.optional(),
  selectionName: z.string().optional(), // preenchido pelo applySelection
  plus: z.array(plusSchema).optional(),
  tags: z.array(tagSchema).optional(),
  icon: z.string().optional(),
  color: z.string().optional(),
  options: optionsField,
  optionsTable: z.boolean().optional(),
});

const itemSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.literal("item"),
  flavor: z.string().optional(),
  skillName: z.string().optional(),
  effects: z.array(z.string()),
  tags: z.array(tagSchema).optional(),
  icon: z.string().optional(),
  value: z.number(),
  options: optionsField,
});

const enemySchema = z.object({
  id: z.string(),
  type: z.literal("enemy"),
  name: z.string(),
  rank: z.enum(["hazard", "lackey", "rival", "boss", "colossus"]),
  flavor: z.string(),
  img: z.string().optional(),
  attack: z.number(),
  defense: z.number(),
  diff: z.number(),
  strat: z.string(),
  skills: z.array(referenceSchema),
  options: optionsField,
});

const clashSchema = z.object({
  id: z.string(),
  type: z.literal("clash"),
  name: z.string(),
  enemies: z.array(referenceSchema),
  diff: z.number(),
});

export type Clash = z.infer<typeof clashSchema>;

const arcaneSchema = skillSchema.omit({ effects: true }).extend({
  type: z.literal("arcane"),
  skillName: z.string(),
  levels: z.array(arcaneLevelSchema), // levels[0] = nível base
});

export type Arcane = Extract<Info, { type: "arcane" }>;

const functionSchema = skillSchema.extend({
  type: z.literal("function"),
  name: z.string(),
  flavor: z.string(),
  text: z.string(),
  skillName: z.string(),
  img: z.string().optional(),
});

export type CombatFunction = Extract<Info, { type: "function" }>;

const speciesSchema = skillSchema.extend({
  type: z.literal("species"),
  name: z.string(),
  flavor: z.string(),
  text: z.string(),
  skillName: z.string(),
});

const infoSchema = z.discriminatedUnion("type", [
  skillSchema,
  guideSchema,
  enemySchema,
  speciesSchema,
  itemSchema,
  guideTableSchema,
  formSchema,
  arcaneSchema,
  functionSchema,
  clashSchema,
]);

const entrySchema = z.union([infoSchema, referenceSchema]);

export type Reference = z.infer<typeof referenceSchema>;

const listSchema = z.object({
  id: z.string(),
  type: z.literal("list"),
  name: z.string(),
  text: z.string().optional(),
  headers: z.array(z.string()),
  render: z.array(z.string()), // keys exibidas, na ordem das colunas
  list: z.array(entrySchema).default([]), // pode ficar vazio com optionsOf
  optionsOf: z.string().optional(), // id do objeto cujas options populam a lista
  quantity: z.enum(["d6", "d6 Explosivo"]).optional(),
  //roll: z.enum(["random", "weighted", "diff"]).optional(), //se tiver uma rolagem ou escolha, indica o tipo
  hidden: z.boolean().optional(), // não exibe a lista no guia
  inline: z.boolean().optional(), // visualização lado a lado
});

export type List = z.infer<typeof listSchema>;

const pathSchema = z.discriminatedUnion("id", [
  z.object({
    id: z.literal("noway"),
    desc: z.literal("Sem Saída"),
    ways: z.literal(0),
  }),
  z.object({
    id: z.literal("smallWay"),
    desc: z.literal("Área Normal (Pequena)"),
    ways: z.literal(1),
  }),
  z.object({
    id: z.literal("twoway"),
    desc: z.literal("Bifurcação"),
    ways: z.literal(2),
  }),
  z.object({
    id: z.literal("crossway"),
    desc: z.literal("Encruzilhada"),
    ways: z.literal(3),
  }),
  z.object({
    id: z.literal("medWay"),
    desc: z.literal("Área Normal (Média)"),
    ways: z.literal(1),
  }),
  z.object({
    id: z.literal("bigWay"),
    desc: z.literal("Área Normal (Grande)"),
    ways: z.literal(1),
  }),
  z.object({
    id: z.literal("special"),
    desc: z.literal("Área Especial"),
    ways: z.literal(1),
  }),
  z.object({
    id: z.literal("exit"),
    desc: z.literal("Saída"),
    ways: z.literal(1),
  }),
]);

type Path = z.infer<typeof pathSchema>;

const contentSchema = z.enum([
  "none",
  "uniqueEncounter",
  "creatureHazard",
  "ambientHazard",
  "blockedPassage",
  "trap",
  "combat",
  "secretPath",
  "shelter",
  "foundFood",
  "friendlyShelter",
  "shopShelter",
  "hiddenTreasure",
  "extraResources",
  "monsterHouse",
]);

const areaSchema = z.object({
  branch: z.number(),
  depth: z.number(),
  id: z.number(),
  type: z.literal("area"),
  path: pathSchema,
  wild: z.boolean(),
  exit: z.boolean(),
  content: z.array(contentSchema),
  rewards: z.array(referenceSchema).optional(),
  enemies: z.array(referenceSchema).optional(),
});

const encounterSchema = referenceSchema.extend({
  extraFlavor: z.string().optional(),
});

const dungeonSchema = z.object({
  id: z.string(),
  type: z.literal("dungeon"),
  name: z.string(),
  flavor: z.string().optional(),
  diff: z.number(),
  exp: z.number(),
  effects: z.array(referenceSchema),
  boss: z.array(referenceSchema),
  enemyList: z.array(clashSchema),
  wildEnemyList: z.array(clashSchema),
  encounters: z.object({
    uniqueEncounter: encounterSchema.optional(),
    creatureHazard: encounterSchema.optional(),
    ambientHazard: encounterSchema.optional(),
    blockedPassage: encounterSchema.optional(),
    trap: encounterSchema.optional(),
  }),
  uniqueResource: referenceSchema,
  map: z.array(z.array(areaSchema)),
  specialFlavors: z.record(z.string(), z.string()).optional(),
  lurk: z.enum(["Agilidade", "Resistência", "Astúcia", "Espírito"]),
});

export type Dungeon = z.infer<typeof dungeonSchema>;

const subSectionSchema = z.object({
  id: z.string(),
  type: z.literal("subSection"),
  name: z.string(),
  text: z.string().optional(),
  list: z.array(z.union([entrySchema, listSchema])),
});

const sectionSchema = z.object({
  id: z.string(),
  type: z.literal("section"),
  name: z.string(),
  list: z.array(
    z.union([entrySchema, subSectionSchema, listSchema, formRowSchema]),
  ),
});

export type Info = z.infer<typeof infoSchema>;
export type Section = z.infer<typeof sectionSchema>;
export type SubSection = z.infer<typeof subSectionSchema>;

export interface Keyword {
  text: string;
  color?: string;
  icon?: string;
}

export type Keywords = Record<string, Keyword>;

const characterSchema = z.object({
  id: z.number(),
  type: z.literal("player"),
  name: z.string(),
  species: referenceSchema,
  function: referenceSchema,
  expansion: referenceSchema.optional(),
  life: z.boolean(),
  agility: z.number(),
  resistance: z.number(),
  wit: z.number(),
  spirit: z.number(),
  skills: z.array(referenceSchema),
  items: z.array(referenceSchema),
  feats: z.array(z.string()).optional(),
  conditions: z.array(z.string()).optional(),
});

export type Character = z.infer<typeof characterSchema>;

const SAVED_KEY = "character.json";
const DUNGEON_KEY = "dungeons.json";

const bullets = (effects: string[]) =>
  effects.length ? "\u25AA " + effects.join("\n\n \u25AA ") : "";

const levelText = (levels: { name: string; effects: string[] }[]) =>
  levels
    .map((l, i) => `**Nível ${i}: ${l.name}**\n${bullets(l.effects)}`)
    .join("\n\n");

const appliesTo = (applyTo: number | number[], i: number) =>
  [applyTo].flat().includes(i);

export const applyTags = (
  effects: string[],
  tags: z.infer<typeof tagSchema>[] = [],
) =>
  effects.map((effect, i) => {
    const labels = tags.flatMap((t) => {
      if (
        typeof t === "string" ||
        t.applyTo === undefined ||
        !appliesTo(t.applyTo, i)
      )
        return [];
      return tagLabels[t.tag] ?? [];
    });
    return labels.length ? `${labels.join(" ")} - ${effect}` : effect;
  });

const textOf = (text: string | string[], tags?: z.infer<typeof tagSchema>[]) =>
  Array.isArray(text) ? bullets(applyTags(text, tags)) : text;

/** Converte tags com applyTo no sinalizador em texto. Outros valores passam sem alteração. */
const toTagLabel = (v: unknown) => {
  const tag = tagSchema.safeParse(v);
  if (!tag.success || typeof tag.data === "string") return v;
  return tag.data.applyTo === undefined ? undefined : tagLabels[tag.data.tag];
};

/** Carrega os JSON, mantém o mapa único id → dica e formata o conteúdo para exibição. */
export const Compendium = {
  keywords: {} as Keywords,
  guideSections: [] as Section[],
  skillSections: [] as Section[],
  arcaneSections: [] as Section[],
  shopSections: [] as Section[],
  enemySections: [] as Section[],
  dungeonSections: [] as Section[],
  allSections: [] as Section[],
  guideSrc: `${import.meta.env.BASE_URL}guide.json`,
  skillSrc: `${import.meta.env.BASE_URL}skills.json`,
  arcaneSrc: `${import.meta.env.BASE_URL}arcanes.json`,
  shopSrc: `${import.meta.env.BASE_URL}items.json`,
  enemySrc: `${import.meta.env.BASE_URL}enemy.json`,
  dungeonSrc: `${import.meta.env.BASE_URL}dungeonGuide.json`,

  dungeons: [] as Dungeon[],
  defaultDungeons: [] as Dungeon[],
  fileDungeons: [] as Dungeon[],
  dungeonsSrc: `${import.meta.env.BASE_URL}dungeons.json`,
  generatorSections: [] as Section[],
  generatorSrc: `${import.meta.env.BASE_URL}generator.json`,
  characters: [] as Character[],
  charactersSrc: `${import.meta.env.BASE_URL}defaultCharacters.json`,
  defaultCount: 0,

  /** Carrega e valida guide.json. Em caso de erro, loga e retorna lista vazia. */
  async load(source: string): Promise<Section[]> {
    try {
      const response = await fetch(source);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return z.array(sectionSchema).parse(await response.json());
    } catch (error) {
      console.error("Erro ao carregar o conteúdo:", error);
      if (error instanceof z.ZodError) {
        for (const issue of error.issues) {
          console.error(
            `[${issue.path.join(".")}] ${issue.code}: ${issue.message}`,
          );
        }
      }
      return [];
    }
  },

  /** Escolhas do objeto, cada uma como grupo de entradas (entrada solta = grupo de um item). */
  choicesOf(owner?: Info): OptionEntry[][] {
    const list = owner && "options" in owner ? (owner.options ?? []) : [];
    return list.map((o) => [o].flat());
  },

  /** Monta uma List com as options do objeto (grupos são achatados). */
  listFromOptions(
    owner: Info,
    meta: Pick<List, "id" | "name" | "headers" | "render">,
  ): List {
    const tags = "tags" in owner ? owner.tags : undefined;
    return {
      ...meta,
      type: "list",
      list: this.choicesOf(owner)
        .flat()
        .map((o) =>
          o.type === "reference"
            ? ({ ...this.resolve(o), quantity: o.quantity ?? 1 } as Info)
            : ((tags ? { ...o, tags } : o) as Info),
        ),
    };
  },
  /** SubSections como guideText, para tooltip e referência. */
  subSections(): Info[] {
    return this.allSections
      .flatMap((s) => s.list)
      .flatMap((e) =>
        !Array.isArray(e) && e.type === "subSection"
          ? [
              {
                id: e.id,
                type: "guideText" as const,
                name: e.name,
                text: e.text ?? "",
              },
            ]
          : [],
      );
  },
  /** Listas declaradas em seções ou subSections. */
  lists(): List[] {
    return this.allSections
      .flatMap((s) => s.list)
      .flatMap((e) =>
        !Array.isArray(e) && e.type === "subSection" ? e.list : [e],
      )
      .flatMap((e) => (!Array.isArray(e) && e.type === "list" ? [e] : []));
  },
  optionsTableOf(info: Info, parent?: Info) {
    if (
      info.type !== "skill" &&
      info.type !== "species" &&
      info.type !== "function"
    )
      return;
    if (!info.optionsTable || info.selectionName) return;

    const min = info.select?.min ?? 1;
    const max = info.select?.max ?? 1;
    const owner = info.select?.type === "parent" ? parent : info;

    const content = this.choicesOf(owner).map((group) => [
      group
        .map((o) => {
          const opt = this.resolve(o);
          const qty =
            o.type === "reference" && o.quantity ? ` x${o.quantity}` : "";
          const text =
            opt.type === "guideText" &&
            Array.isArray(opt.text) &&
            opt.text.length
              ? `\n${textOf(opt.text, info.tags)}`
              : "";
          return `${this.getTitle(opt)}${qty}${text}`;
        })
        .join(" + "),
    ]);
    if (!content.length) return;

    const range = min === max ? `${max}` : `${min} a ${max}`;
    return { headers: [`Escolha ${range}:`], content };
  },
  /** Gera keywords a partir de uma lista de itens. Ids repetidos sobrescrevem os anteriores. */
  register(infos: Info[]): void {
    for (const info of infos) {
      this.keywords[info.id] = this.getKeyword(info);
    }
  },

  /** Achata a list de uma seção: devolve os Info, incluindo os de dentro de subSections. */
  flatten(list: Section["list"]): Info[] {
    return list.flatMap((e) => {
      if (Array.isArray(e)) return e;
      if (e.type === "subSection" || e.type === "list")
        return this.flatten(e.list);
      return e.type === "reference" ? [] : [e];
    });
  },

  /** Troca uma referência pelo Info indicado. */
  resolve(entry: Info | Reference, parent?: Info): Info {
    if (entry.type !== "reference") return entry;
    const found = this.flatten(this.allSections.flatMap((s) => s.list)).find(
      (i) => i.id === entry.id,
    );
    if (found?.type === "arcane")
      return this.applyLevel(found, entry.level ?? 0);
    if (
      found?.type === "skill" ||
      found?.type === "species" ||
      found?.type === "function"
    ) {
      let result = entry.selection
        ? this.applySelection(found, entry.selection, parent)
        : found;

      if (entry.optionsTable !== undefined)
        result = { ...result, optionsTable: entry.optionsTable };
      return entry.plus ? this.applyPlus(result, entry.plus) : result;
    }
    if (!found) {
      const list = this.lists().find((l) => l.id === entry.id);
      if (list) return this.toGuideTable(list);
    }
    return (
      found ??
      this.subSections().find((s) => s.id === entry.id) ?? {
        id: entry.id,
        type: "guideText",
        name: "Referência não encontrada",
        text: entry.id,
      }
    );
  },
  /** Carrega todas as fontes e preenche o mapa de keywords. */
  async init(): Promise<void> {
    this.guideSections = await this.load(this.guideSrc);
    this.skillSections = await this.load(this.skillSrc);
    this.arcaneSections = await this.load(this.arcaneSrc);
    this.shopSections = await this.load(this.shopSrc);
    this.enemySections = await this.load(this.enemySrc);
    const guide = await this.loadJson(
      this.dungeonSrc,
      z.union([sectionSchema, dungeonSchema]),
    );
    this.dungeonSections = guide.filter(
      (e): e is Section => e.type === "section",
    );
    this.defaultDungeons = guide.filter(
      (e): e is Dungeon => e.type === "dungeon",
    );
    this.generatorSections = await this.load(this.generatorSrc);
    this.allSections = [
      ...this.guideSections,
      ...this.skillSections,
      ...this.arcaneSections,
      ...this.shopSections,
      ...this.enemySections,
      ...this.dungeonSections,
    ];
    this.register(this.subSections());
    this.register(this.allSections.flatMap((s) => this.flatten(s.list)));
    for (const list of this.lists()) {
      if (this.keywords[list.id]) continue; // itens têm prioridade
      const body =
        list.text ??
        bullets(this.toGuideTable(list).content.map((r) => r.join(": ")));
      this.keywords[list.id] = {
        text: [list.name, body].filter(Boolean).join("\n\n"),
        icon: "",
      };
    }
    this.fileDungeons = await this.loadJson(this.dungeonsSrc, dungeonSchema);
    this.dungeons = this.mergeDungeons();
    const defaults = await this.loadJson(this.charactersSrc, characterSchema);
    this.defaultCount = defaults.length;
    this.characters = [
      ...defaults.map((d): Character => {
        const edit = localStorage.getItem(`edit:character-${d.id}`);
        return edit ? JSON.parse(edit) : d;
      }),
      ...this.loadSaved(),
    ];
  },

  /** Personagens salvos no navegador (chave character.json). */
  loadSaved(): Character[] {
    try {
      return z
        .array(characterSchema)
        .parse(JSON.parse(localStorage.getItem(SAVED_KEY) ?? "[]"));
    } catch {
      return [];
    }
  },

  /** Adiciona o personagem à lista salva e à lista em memória. */
  saveCharacter(c: Character) {
    localStorage.setItem(SAVED_KEY, JSON.stringify([...this.loadSaved(), c]));
    this.characters.push(c);
  },

  /** Remove um personagem salvo (os padrão não são afetados). */
  deleteCharacter(id: number) {
    // Limpa as marcações "Usado" do personagem
    Object.keys(localStorage)
      .filter((key) =>
        ["used", "equipped"].some((f) =>
          key.startsWith(`${f}:character-${id}-`),
        ),
      )
      .forEach((key) => localStorage.removeItem(key));

    const saved = this.loadSaved().filter((c) => c.id !== id);
    localStorage.setItem(SAVED_KEY, JSON.stringify(saved));
    this.characters = [
      ...this.characters.slice(0, this.defaultCount),
      ...saved,
    ];
  },

  /** Salvos são atualizados na lista; padrões ganham uma cópia editada. */
  updateCharacter(c: Character) {
    const saved = this.loadSaved();
    const i = saved.findIndex((s) => s.id === c.id);
    if (i < 0)
      return localStorage.setItem(`edit:character-${c.id}`, JSON.stringify(c));
    saved[i] = c;
    localStorage.setItem(SAVED_KEY, JSON.stringify(saved));
  },

  loadSavedDungeons(): Dungeon[] {
    try {
      return z
        .array(dungeonSchema)
        .parse(JSON.parse(localStorage.getItem(DUNGEON_KEY) ?? "[]"));
    } catch {
      return [];
    }
  },

  isDefaultDungeon(id: string) {
    return this.defaultDungeons.some((d) => d.id === id);
  },

  /** Padrões, depois os do dungeons.json e os salvos (o salvo vence no mesmo id). */
  mergeDungeons(): Dungeon[] {
    const extras = new Map(
      [...this.fileDungeons, ...this.loadSavedDungeons()].map((d) => [d.id, d]),
    );
    return structuredClone([
      ...this.defaultDungeons,
      ...[...extras.values()].filter((d) => !this.isDefaultDungeon(d.id)),
    ]);
  },

  /** Um covil padrão é salvo como cópia; um salvo é atualizado. */
  saveDungeon(d: Dungeon) {
    const copy = this.isDefaultDungeon(d.id);
    const entry = copy
      ? { ...d, id: `${d.id}-${Date.now()}`, name: `${d.name} (salvo)` }
      : d;
    const saved = this.loadSavedDungeons();
    const i = saved.findIndex((s) => s.id === entry.id);
    if (i >= 0) saved[i] = entry;
    else saved.push(entry);
    localStorage.setItem(DUNGEON_KEY, JSON.stringify(saved));
    if (copy) this.dungeons = this.mergeDungeons();
  },

  deleteDungeon(id: string) {
    const others = this.loadSavedDungeons().filter((s) => s.id !== id);
    localStorage.setItem(DUNGEON_KEY, JSON.stringify(others));
    this.dungeons = this.mergeDungeons();
  },

  getKeyword(info: Info): Keyword {
    return {
      text: [this.getTitle(info), this.getTooltipText(info)].join("\n\n"),
      color: this.getColor(info),
      icon: this.getIcon(info),
    };
  },

  getTitle(info: Info): string {
    switch (info.type) {
      case "guideText":
      case "species":
      case "function":
        return [info.icon ?? "", info.name].join(" ");
      case "skill":
        return [info.skillName ?? "", info.icon ?? ""].join(" ");
      case "arcane":
        const lv = info.levels.map((l) => l.name);
        const names = new Intl.ListFormat("pt-BR", {
          style: "long",
          type: "conjunction",
        }).format(lv);

        return `${info.skillName} - Nível ${info.levels.length - 1}: ${names}`;
      case "item":
        return [info.name ?? "", info.icon ?? ""].join(" ");
      case "guideTable":
      case "form":
      case "clash":
        return info.name;
      case "enemy":
        return `${info.name} - DIF ${info.diff}`;
    }
  },

  getFullDescription(info: Info): string {
    switch (info.type) {
      case "guideText":
        return textOf(info.text, info.tags);
      case "skill": {
        const desc = bullets(applyTags(info.effects, info.tags));
        return info.flavor ? `*${info.flavor}*\n\n${desc}` : desc;
      }
      case "arcane": {
        const desc = levelText(info.levels);
        return info.flavor ? `*${info.flavor}*\n\n${desc}` : desc;
      }

      case "species":
      case "function":
        return `${info.flavor ? "*" + info.flavor + "* \n\n" : ""} ${info.text}\n\n **${info.skillName}:**\n${bullets(applyTags(info.effects, info.tags))}`;

      case "item": {
        const desc = bullets(info.effects);
        return info.skillName
          ? `${this.getValue(info)} \n ${info.flavor ? "*" + info.flavor + "* \n\n" : "\n"} ${info.skillName ? "**" + info.skillName + ":**\n" : ""} ${desc}`
          : `${this.getValue(info)} \n ${info.flavor ? "*" + info.flavor + "* \n\n" : "\n"} ${desc}`;
      }
      case "guideTable":
      case "form":
        return "";
      case "enemy":
        let desc = `${info.flavor ? "*" + info.flavor + "* \n\n" : ""} **Ataque: ${info.attack}    Defesa: ${info.defense} \n\n Estratégia:** *${info.strat}* \n\n **Habilidades:** \n`;
        info.skills.forEach((ref) => {
          const skill = this.resolve(ref, info);
          if (skill.type !== "skill") return;
          desc += `**${skill.skillName}:** ${applyTags(skill.effects, skill.tags).join("\n")} \n\n`;
        });
        return desc;
      case "clash":
        return info.enemies
          .map((e) => {
            const enemy = this.resolve(e);
            return `[[${e.id}:${enemy.type === "enemy" ? enemy.name : e.id}]]`;
          })
          .join("\n");
    }
  },

  getTooltipText(info: Info): string {
    switch (info.type) {
      case "guideText":
        return textOf(info.text, info.tags);
      case "skill":
        return bullets(applyTags(info.effects, info.tags));
      case "arcane":
        return levelText(info.levels);
      case "species":
      case "function":
        return `${info.text}\n\n${info.skillName}:\n${bullets(info.effects)}`;
      case "item":
        return info.skillName
          ? `${info.skillName}:\n${bullets(info.effects)} \n\n ${this.getValue(info)}`
          : `${bullets(info.effects)} \n\n ${this.getValue(info)}`;
      case "guideTable":
      case "form":
        return "";
      case "enemy":
        return `${info.flavor ? "*" + info.flavor + "* \n\n" : ""}`;
      case "clash":
        return info.enemies
          .map((e) => {
            const enemy = this.resolve(e);
            return `[[${e.id}:${enemy.type === "enemy" ? enemy.name : e.id}]]`;
          })
          .join("\n");
    }
  },

  getColor(info: Info): string {
    switch (info.type) {
      case "guideText":
      case "skill":
      case "arcane":
      case "function":
        return info.color ?? "";
      case "species":
      case "item":
      case "guideTable":
      case "form":
      case "clash":
        return "";

      case "enemy":
        return "";
    }
  },

  getValue(info: Info): string {
    switch (info.type) {
      case "guideText":
      case "guideTable":
      case "skill":
      case "arcane":
      case "species":
      case "enemy":
      case "form":
      case "function":
      case "clash":
        return "";

      case "item":
        return `Valor: ${info.value} DO`;
    }
  },

  getIcon(info: Info): string {
    switch (info.type) {
      case "guideText":
      case "skill":
      case "species":
      case "item":
        return info.icon ?? "";
      default:
        return "";
    }
  },

  /** Converte uma list em guideTable, exibindo apenas as keys listadas em render. */
  toGuideTable(list: List): GuideTable {
    const entries = list.optionsOf
      ? this.listFromOptions(
          this.resolve({ id: list.optionsOf, type: "reference" }),
          list,
        ).list
      : list.list;

    const content = entries.map((entry) => {
      const info = {
        ...this.resolve(entry),
        ...(entry.type === "reference" && entry.quantity
          ? { quantity: entry.quantity }
          : {}),
        ...(entry.type === "reference" && entry.quantityType
          ? { quantityType: entry.quantityType }
          : {}),
        ...(entry.type === "reference" && entry.selectionType
          ? { selectionType: entry.selectionType }
          : {}),
      } as Info;
      const row = list.render.map((key) => {
        const value = (info as Record<string, unknown>)[key];
        if (key === "skillName" && info.type === "arcane")
          return this.getTitle(info);
        if ((key === "effects" || key === "text") && Array.isArray(value)) {
          const tags = (info as { tags?: z.infer<typeof tagSchema>[] }).tags;
          return bullets(applyTags(value as string[], tags));
        }
        return [value]
          .flat()
          .map(toTagLabel)
          .filter((v) => typeof v === "string" || typeof v === "number")
          .join("\n");
      });
      if (row[0]) row[0] = `[[${entry.id}:${row[0]}]]`;
      return row;
    });

    // Mantém só colunas com algum valor (todas, se a lista estiver vazia)
    const used = (_: unknown, col: number) =>
      !content.length || content.some((row) => row[col]);

    return {
      id: list.id,
      type: "guideTable",
      name: list.name,
      ...(list.text ? { text: list.text } : {}),
      ...(list.inline ? { inline: true } : {}),
      headers: list.headers.filter(used),
      content: content.map((row) => row.filter(used)),
    };
  },

  async loadJson<T>(source: string, schema: z.ZodType<T>): Promise<T[]> {
    try {
      const response = await fetch(source);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return z.array(schema).parse(await response.json());
    } catch (error) {
      console.error(`Erro ao carregar ${source}:`, error);
      return [];
    }
  },

  applySelection<T extends Skill | Species | CombatFunction>(
    skill: T,
    selection: string | string[],
    parent?: Info,
  ): T {
    if (!skill.select) return skill;
    const { type } = skill.select;
    const groups =
      type === "self"
        ? this.choicesOf(skill)
        : type === "parent"
          ? this.choicesOf(parent)
          : [];
    const chosen = [selection].flat().flatMap((id) => {
      const entries = groups.find((g) => g[0]?.id === id) ?? [];
      return (
        entries.length ? entries : [{ id, type: "reference" as const }]
      ).map((o) => this.resolve(o) as Record<string, unknown>);
    });
    const fill = (text: string) =>
      text.replace(
        /\{(?:(\d+)\.)?(\w+)\}/g,
        (match: string, i: string | undefined, key: string) => {
          const from = i === undefined ? chosen : [chosen[Number(i)]];
          const values = from
            .map((c) => c?.[key])
            .filter((v) => typeof v === "string");
          return values.length ? values.join(", ") : match;
        },
      );

    // Sem select.effects, uma option com effects próprios substitui os da habilidade
    const own = chosen.flatMap((c) =>
      c.type === "guideText" && Array.isArray(c.text)
        ? (c.text as string[])
        : [],
    );

    return {
      ...skill,
      effects: (
        skill.select.effects ??
        (own.length ? own : undefined) ??
        skill.effects
      ).map(fill),
      selectionName: fill(
        skill.select.name ??
          chosen
            .map((c) => String(c.skillName ?? c.name ?? c.title ?? ""))
            .join(", "),
      ),
    };
  },

  applyPlus<T extends Skill | Species | CombatFunction>(
    skill: T,
    ids: string[],
  ): T {
    const extras = (skill.plus ?? [])
      .filter((p) => ids.includes(p.id))
      .flatMap((p) => p.extraEffect.map((e) => `[ [[${p.id}:+]] ] - ${e}`));
    return { ...skill, effects: [...skill.effects, ...extras] };
  },

  applyLevel(arcane: Arcane, level: number): Arcane {
    return { ...arcane, levels: arcane.levels.slice(0, level + 1) };
  },
};
