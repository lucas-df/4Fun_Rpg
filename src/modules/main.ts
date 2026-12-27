// Ponto de entrada: carregado por index.html para importar e inicializar os módulos.
// Por ora só inicializa a página inicial, o módulo Guide.
import { ViewModule } from "./view.js";
import {
  GuideModule,
  SkillsModule,
  ArcaneModule,
  EnemyModule,
  CharacterModule,
} from "./guide/guide.js";
import { ShopModule } from "./itemShop/itemShop.js";
import { DungeonModule } from "./dungeonCrawler/dungeonCrawler.js";
import { Compendium } from "./compendium/compendium.js";
import { GeneratorModule } from "./generator/generator.js";
import { CombatModule } from "./combat/combat.js";

async function loadPage(page: string) {
  switch (page) {
    case "guide":
      await GuideModule.init();
      break;
    case "skills":
      await SkillsModule.init();
      break;
    case "arcanes":
      await ArcaneModule.init();
      break;
    case "shop":
      await ShopModule.init();
      break;
    case "enemy":
      await EnemyModule.init();
      break;
    case "dungeon":
      await DungeonModule.init();
      break;
    case "generator":
      await GeneratorModule.init();
      break;
    case "characters":
      await CharacterModule.init();
      break;
    case "combat":
      await CombatModule.init();
      break;
  }
}

async function start() {
  ViewModule.init(loadPage);
  await Compendium.init();
  await loadPage(ViewModule.currentPage);
}
document.getElementById("log-toggle")?.addEventListener("change", (e) => {
  const show = (e.target as HTMLInputElement).checked;
  document.body.classList.toggle("hide-log", !show);
});
start();
