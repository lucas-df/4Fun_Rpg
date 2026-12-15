import { SectionPage } from "../pageBuilder/pageBuilder.js";
import { Compendium } from "../compendium/compendium.js";
import { ViewModule } from "../view.js";
import type { Dungeon, Info, Reference } from "../compendium/compendium.js";

type Area = Dungeon["map"][number][number];

const contentLabels: Record<Area["content"][number], string> = {
  none: "Vazio",
  uniqueEncounter: "Especial do covil",
  creatureHazard: "Criatura Agressiva",
  ambientHazard: "Perigo da Vegetação ou Terreno",
  blockedPassage: "Passagem Impedida",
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

/** Mostra as informações da área na coluna da direita (#toc). */
const showArea = (a: Area) => {
  const toc = document.getElementById("toc");
  if (!toc) return;

  const names = (refs?: Reference[]) =>
    refs?.length
      ? refs.map((r) => Compendium.getTitle(Compendium.resolve(r))).join("\n")
      : "Nenhum";

  const rows: [string, string][] = [
    ...(a.wild
      ? [["Selvagem", "Esta área é selvagem."] as [string, string]]
      : []),
    ["Descrição", a.path.desc],
    ["Caminhos", String(a.path.ways)],
    ["Conteúdo", a.content.map((c) => contentLabels[c]).join("\n")],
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
    title: d.name,
    text: `${d.flavor ? `*${d.flavor}*\n\n` : ""}**Dificuldade:** ${d.diff}\n**Nível de Civilização:** ${d.civ}`,
  }),
  ...d.effects.map((e, i) =>
    toTopic(
      { id: `${d.id}-effect${i}`, type: "skill", ...e },
      "Efeitos de Covil",
    ),
  ),
  toTopic(d.uniqueResource, "Recurso Único"),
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

/** Painel com os blocos colapsáveis de Inimigos e Encontros. */
const dungeonExtras = (d: Dungeon) => {
  const panel = document.createElement("div");
  panel.className = "dungeon-extras";

  const enemies = d.enemyList
    .map((r) => Compendium.resolve(r))
    .flatMap((e) => (e.type === "enemy" ? [[e.name, String(e.diff)]] : []));

  panel.append(
    collapsible(
      "Encontros",
      ViewModule.renderTable(
        ["Encontro"],
        d.encounters.map((e) => [e]),
        Compendium.keywords,
      ),
    ),
    collapsible(
      "Lista de Inimigos",
      ViewModule.renderTable(["Nome", "DIF"], enemies, Compendium.keywords),
    ),
  );

  return panel;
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
        info.querySelector(".topic")?.prepend(dungeonExtras(d));
        ViewModule.renderDungeonMap(map, d.map, showArea);
      },
    })),
});
