import { SectionPage } from "../pageBuilder/pageBuilder.js";
import { Compendium } from "../compendium/compendium.js";
import type { Form } from "../compendium/compendium.js";

import type {
  Info,
  List,
  Section,
  SubSection,
} from "../compendium/compendium.js";

/** Listas padrão do gerador, construídas a partir das fontes do Compendium. */
export const GeneratorLists = {
  enemyList: [] as unknown as List,

  /** Constrói as listas. Deve ser chamado após Compendium.init(). */
  init() {
    this.enemyList ??= buildList(Compendium.enemySections, {
      id: "enemyList",
      title: "Lista de Inimigos",
      headers: ["Nome", "DIF"],
      render: ["name", "diff"],
      type: "enemy",
    });
  },
};

type Source = Section | SubSection | List | Info | Source[];
/** Achata qualquer fonte em Info. Referências são resolvidas pelo Compendium. */
const collect = (src: Source): Info[] =>
  Array.isArray(src)
    ? src.flatMap(collect)
    : src.type === "section" || src.type === "subSection" || src.type === "list"
      ? Compendium.flatten(src.list)
      : [src];

/** Cria um List com referências aos Info da fonte, filtrando opcionalmente por type. */
export const buildList = (
  src: Source,
  opts: Pick<List, "id" | "title" | "headers" | "render"> & {
    type?: Info["type"];
  },
): List => {
  const { type, ...meta } = opts;
  return {
    ...meta,
    type: "list",
    list: collect(src)
      .filter((i) => !type || i.type === type)
      .map((i) => ({ id: i.id, type: "reference" as const })),
  };
};
/** Valores preenchidos, por id do campo. */
const values: Record<string, string> = {};

/** Cria o input de um campo e guarda o valor digitado. */
const renderField = (f: Form): Node => {
  const input = document.createElement("input");
  input.type = f.input ?? "text";
  input.id = `field-${f.id}`;
  input.value = values[f.id] ?? "";
  input.addEventListener("input", () => {
    values[f.id] = input.value;
  });
  return input;
};

export const GeneratorModule = new SectionPage({
  partial: `${import.meta.env.BASE_URL}generator.html`,
  getSections: () => {
    GeneratorLists.init();
    return Compendium.generatorSections;
  },
  renderForm: renderField,
});
