import { z } from "zod";

const tagSchema = z.enum([
  "action",
  "reaction",
  "fabrication",
  "+",
  "/rest",
  "/round",
  "uses",
  "consumable",
  "resource",
  "magic",
  "select",
]);

const skillSchema = z.object({
  id: z.string(),
  type: z.literal("skill"),
  flavor: z.string().optional(),
  skillName: z.string().optional(),
  skillEffects: z.array(z.string()),
  tags: z.array(tagSchema).optional(),
  icon: z.string().optional(),
  color: z.string().optional(),
});

const speciesSchema = z.object({
  id: z.string(),
  type: z.literal("species"),
  title: z.string(),
  flavor: z.string(),
  text: z.string(),
  skillName: z.string(),
  skillEffects: z.array(z.string()),
  tags: z.array(tagSchema).optional(),
  icon: z.string().optional(),
});

const guideSchema = z.object({
  id: z.string(),
  type: z.literal("guideText"),
  title: z.string(),
  text: z.string(),
  icon: z.string().optional(),
  color: z.string().optional(),
  img: z.string().optional(),
});

const itemSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.literal("item"),
  flavor: z.string().optional(),
  skillName: z.string().optional(),
  skillEffects: z.array(z.string()),
  tags: z.array(tagSchema).optional(),
  icon: z.string().optional(),
  value: z.number(),
});

const infoSchema = z.discriminatedUnion("type", [
  skillSchema,
  guideSchema,
  speciesSchema,
  itemSchema,
]);

const sectionSchema = z.object({
  id: z.string(),
  type: z.literal("section"),
  title: z.string(),
  list: z.array(infoSchema),
});

export type Info = z.infer<typeof infoSchema>;
export type Section = z.infer<typeof sectionSchema>;

export interface Keyword {
  text: string;
  color?: string;
}

export type Keywords = Record<string, Keyword>;

const bullets = (effects: string[]) => "\u25AA " + effects.join("\n\n \u25AA ");

/** Carrega os JSON, mantém o mapa único id → dica e formata o conteúdo para exibição. */
export const Compendium = {
  keywords: {} as Keywords,
  guideSections: [] as Section[],
  shopSections: [] as Section[],
  allSections: [] as Section[],
  guideSrc: `${import.meta.env.BASE_URL}guide.json`,
  shopSrc: `${import.meta.env.BASE_URL}equipment.json`,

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

  /** Gera keywords a partir de uma lista de itens. Ids repetidos sobrescrevem os anteriores. */
  register(infos: Info[]): void {
    for (const info of infos) {
      this.keywords[info.id] = this.getKeyword(info);
    }
  },

  /** Carrega todas as fontes e preenche o mapa de keywords. */
  async init(): Promise<void> {
    this.guideSections = await this.load(this.guideSrc);
    this.shopSections = await this.load(this.shopSrc);
    this.allSections = [...this.guideSections, ...this.shopSections];
    this.register(this.allSections.flatMap((s) => s.list));
  },

  getKeyword(info: Info): Keyword {
    return {
      text: [this.getTitle(info), this.getTooltipText(info)].join("\n\n"),
      color: this.getColor(info),
    };
  },

  getTitle(info: Info): string {
    switch (info.type) {
      case "guideText":
      case "species":
        return [info.icon ?? "", info.title].join(" ");
      case "skill":
        return [info.icon ?? "", info.skillName ?? ""].join(" ");
      case "item":
        return [info.icon ?? "", info.name ?? ""].join(" ");
    }
  },

  getFullDescription(info: Info): string {
    switch (info.type) {
      case "guideText":
        return info.text;
      case "skill": {
        const desc = bullets(info.skillEffects);
        return info.flavor ? `*${info.flavor}*\n\n${desc}` : desc;
      }
      case "species":
        return `*${info.flavor}*\n\n${info.text}\n\n**${info.skillName}**:\n${bullets(info.skillEffects)}`;
      case "item": {
        const desc = bullets(info.skillEffects);
        return info.skillName
          ? `${this.getValue(info)} \n\n ${info.flavor ? "*" + info.flavor + "* \n" : ""} ${info.skillName ? "**" + info.skillName + ":**\n" : ""} ${desc}`
          : `${this.getValue(info)} \n\n ${info.flavor ? "*" + info.flavor + "* \n" : ""} ${desc}`;
      }
    }
  },

  getTooltipText(info: Info): string {
    switch (info.type) {
      case "guideText":
        return info.text;
      case "skill":
        return bullets(info.skillEffects);
      case "species":
        return `${info.text}\n\n${info.skillName}:\n${bullets(info.skillEffects)}`;
      case "item":
        return info.skillName
          ? `${info.skillName}:\n${bullets(info.skillEffects)} \n\n ${this.getValue(info)}`
          : `${bullets(info.skillEffects)} \n\n ${this.getValue(info)}`;
    }
  },

  getColor(info: Info): string {
    switch (info.type) {
      case "guideText":
      case "skill":
        return info.color ?? "";
      case "species":
      case "item":
        return "";
    }
  },

  getValue(info: Info): string {
    switch (info.type) {
      case "guideText":
      case "skill":
      case "species":
        return "";

      case "item":
        return `Valor: ${info.value} DO`;
    }
  },
};
