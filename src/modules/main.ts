// Ponto de entrada: carregado por index.html para importar e inicializar os módulos.
// Por ora só inicializa a página inicial, o módulo Guide.
import { ViewModule } from "./view.js";
import { GuideModule } from "./guide/guide.js";
import { Compendium } from "./compendium/compendium.js";

async function start() {
  ViewModule.init();
  await Compendium.init(); // dados e keywords prontos antes dos módulos
  await GuideModule.init();
}
start();
