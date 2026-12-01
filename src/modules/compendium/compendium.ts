import { GuideContent } from "../guide/guide.model.js";
import type { Info, Keywords } from "../guide/guide.model.js";

/** Carrega os JSON e mantém o mapa único id → dica, compartilhado entre módulos. */
export const Compendium = {
  keywords: {} as Keywords,

  /** Gera keywords a partir de uma lista de itens. Ids repetidos sobrescrevem os anteriores. */
  register(infos: Info[]): void {
    for (const info of infos) {
      this.keywords[info.id] = GuideContent.getKeyword(info);
    }
  },

  /** Carrega todas as fontes e preenche o mapa de keywords. */
  async init(): Promise<void> {
    const sections = await GuideContent.init();
    this.register(sections.flatMap((s) => s.list));
    // Skillbook: carregar sua fonte aqui e chamar this.register(...)
  },
};
