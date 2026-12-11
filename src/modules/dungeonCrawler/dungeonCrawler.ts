import { SectionPage } from "../pageBuilder/pageBuilder.js";
import { Compendium } from "../compendium/compendium.js";
import { ViewModule } from "../view.js";

export const DungeonModule = new SectionPage({
  partial: `${import.meta.env.BASE_URL}dungeon.html`,
  getSections: () => Compendium.dungeonSections,
  extraTabs: () =>
    Compendium.dungeons.map((d) => ({
      title: d.name,
      render: (box) =>
        ViewModule.renderDungeonMap(box, d.map, (id) =>
          console.log("Área selecionada:", id),
        ),
    })),
});
