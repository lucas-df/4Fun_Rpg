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

type TagSchema = z.infer<typeof tagSchema>;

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

type SkillSchema = z.infer<typeof skillSchema>;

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

type SpeciesSchema = z.infer<typeof speciesSchema>;

// Formato do conteúdo para exibição no guia. As chaves devem coincidir
// com os valores dos atributos data-field do guide.html.
const guideSchema = z.object({
  id: z.string(),
  type: z.literal("guideText"),
  title: z.string(),
  text: z.string(),
  icon: z.string().optional(),
  color: z.string().optional(),
  img: z.string().optional(),
});

export type Guide = z.infer<typeof guideSchema>;

const infoSchema = z.discriminatedUnion("type", [
  skillSchema,
  guideSchema,
  speciesSchema,
]);

export type Info = z.infer<typeof infoSchema>;

const sectionSchema = z.object({
  id: z.string(),
  type: z.literal("section"),
  title: z.string(),
  list: z.array(infoSchema),
});

export type Section = z.infer<typeof sectionSchema>;

interface Keyword {
  text: string;
  color?: string;
}

export type Keywords = Record<string, Keyword>;

/**
 * Componente Model. Tratamento de dados, Import/export funções lógicas, etc.
 */
export const GuideContent = {
  sections: [] as Section[],
  src: `${import.meta.env.BASE_URL}guide.json`,

  async init(): Promise<Section[]> {
    try {
      const response = await fetch(this.src);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      this.sections = z.array(sectionSchema).parse(await response.json());
    } catch (error) {
      console.error("Erro ao carregar o conteúdo:", error);
      if (error instanceof z.ZodError) {
        for (const issue of error.issues) {
          console.error(
            `[${issue.path.join(".")}] ${issue.code}: ${issue.message}`,
          );
        }
      }
    }
    return this.sections;
  },

  /**
   * Monta lista de palavras chave que sinalizam criação de dicas flutuantes
   */
  setupKeywords(): Keywords {
    const infos = this.sections.flatMap((section) => section.list);
    const keywords = Object.fromEntries(
      infos.map((info) => [info.id, this.getKeyword(info)]),
    );

    return keywords;
  },

  getKeyword(info: Info): Keyword {
    const title = [this.getTitle(info)].join(" ");
    const desc = this.getFullDescription(info);
    const color = this.getColor(info);
    return { text: [title, desc].join("\n\n"), color: color };
  },

  getTitle(info: Info) {
    switch (info.type) {
      case "guideText":
        return [info.icon ?? "", info.title].join(" ");
      case "skill":
        return [info.icon ?? "", info.skillName ?? ""].join(" ");
      case "species":
        return [info.icon ?? "", info.title].join(" ");
    }
  },

  getFullDescription(info: Info) {
    switch (info.type) {
      case "guideText":
        return info.text;
      case "skill":
        const desc = "\u25AA " + info.skillEffects.join("\n\n \u25AA ");
        return info.flavor ? info.flavor + desc : desc;
      case "species":
        return (
          info.flavor +
          "\n\n" +
          info.text +
          "\n\n" +
          info.skillName +
          ":\n" +
          "\u25AA " +
          info.skillEffects.join("\n\n \u25AA ")
        );
    }
  },

  getTooltipText(info: Info) {
    switch (info.type) {
      case "guideText":
        return info.text;
      case "skill":
        return "\u25AA " + info.skillEffects.join("\n\n \u25AA ");
      case "species":
        return (
          info.text +
          "\n\n" +
          info.skillName +
          ":\n" +
          "\u25AA " +
          info.skillEffects.join("\n\n \u25AA ")
        );
    }
  },

  getColor(info: Info) {
    switch (info.type) {
      case "guideText":
        return info.color ?? "";
      case "skill":
        return info.color ?? "";
      case "species":
        return "";
    }
  },
};
