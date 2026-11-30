//Contém as funções para manipulação de DOM e elementos HTML
import type { Keywords, Section } from "./guide/guide.model.js";

/**
 * Injeta um fragmento HTML (partial) em um elemento da página.
 * - partialPath: caminho do .html, relativo à URL da página (index.html), não ao arquivo .ts
 * - targetId: id do elemento que recebe o HTML
 * - Substitui TODO o conteúdo anterior do alvo (innerHTML)
 * - Retorna o elemento alvo, para o chamador (módulo) manipular o conteúdo recém-inserido
 * - Lança erro se o alvo não existir ou se o fetch falhar
 */

/**Função para inserir um html parcial no conteúdo da pagina index */
export const ViewModule = {
  currentPage: "guide",
  sidebar: document.getElementById("sidebar") as HTMLElement,
  sidebarToggle: document.getElementById("toggle") as HTMLButtonElement,

  init() {
    this.sidebarControl();
  },

  /**
   * Gera eventos de controle de Visualização da Barra lateral
   */
  sidebarControl() {
    this.sidebarToggle.addEventListener("click", (): void => {
      this.sidebar.classList.toggle("closed");
    });

    const pageBtns =
      document.querySelectorAll<HTMLButtonElement>("[data-page]");
    pageBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        this.activateBtn(this.sidebar, btn);
      });
    });
  },
  /**
   * Função para controlar o botão ativo em uma lista.
   * @param btnList Lista de botões do grupo.
   * @param active  Botão ativo clicado. Deve estar dentro do grupo.
   */
  activateBtn(parent: HTMLElement, active: HTMLButtonElement) {
    const btnList = parent?.querySelectorAll<HTMLButtonElement>("button") ?? [];
    btnList.forEach((btn) => btn.classList.remove("active"));
    active.classList.add("active");
  },

  async renderPartialPage(partialPath: string): Promise<HTMLElement> {
    const target = document.getElementById("content");
    if (!target) throw new Error(`Elemento não encontrado`);

    const response = await fetch(partialPath);
    if (!response.ok) throw new Error(`Falha ao carregar ${partialPath}`);
    target.innerHTML = await response.text();

    return target;
  },
  /**
   * Preenche Elementos HTML com texto a partir de objetos com string.
   * @param target Elemento HTML a ser preenchido. Deve ter um "data-field".
   * @param content Objeto com conteudo em strings. Chave deve corresponder a um campo "data-field"
   */
  fillContent(target: HTMLElement, content: Record<string, unknown>) {
    // Filtra objetos para obter apenas seus campos com strings
    // Para cada elemento com data-field="x", troca o texto por content["x"].
    // Campos sem valor correspondente em content ficam com o texto original do HTML.
    const stringfields = this.onlyStrings(content);
    target.querySelectorAll<HTMLElement>("[data-field]").forEach((el) => {
      const value = stringfields[el.dataset.field ?? ""];
      if (value !== undefined) el.textContent = value; // textContent evita injeção de HTML
    });
    console.log("Conteúdo injetado");
  },

  /**
   * Retorna texto limpo sem marcação de dicas flutuantes
   * @param raw
   * @returns
   */
  cleanupTooltip(raw: string): string {
    const TooltipMarkup = /\[\[\s*"?([^"\]|]+?)"?\s*\:\s*"?([^\]]+?)"?\s*\]\]/g;
    return raw.replace(
      TooltipMarkup,
      (_completo, _id: string, displayText: string) => displayText.trim(),
    );
  },
  /**
   * Cria um objeto HTML span de Dica flutuante
   * @param displayText Texto sublinhado linkado ao tooltip.
   * @param tipText Texto da dica
   * @returns
   */
  createTooltip(
    displayText: string,
    text: string,
    color?: string,
  ): HTMLSpanElement {
    const span = document.createElement("span");
    span.className = "tooltip";
    span.tabIndex = 0;
    span.dataset.tip = this.cleanupTooltip(text); // dica tratada
    if (color && CSS.supports("color", color)) {
      span.style.setProperty("--tip-clr", color); // só neste span
    }
    span.textContent = displayText;
    return span;
  },

  /**
   * Recebe texto bruto e uma lista de termos e dicas. Retorna um fragmento HTML com texto e dicas flutuantes simples (apenas texto).
   * @param text
   * @param keywords
   * @returns
   */
  addTooltips(text: string, keywords: Keywords): DocumentFragment {
    const TooltipMarkup = /\[\[\s*"?([^"\]|]+?)"?\s*\:\s*"?([^\]]+?)"?\s*\]\]/g;
    const frag = document.createDocumentFragment();
    let last = 0;

    for (const m of text.matchAll(TooltipMarkup)) {
      const [full, idRaw, rawText] = m;
      const start = m.index ?? 0;
      if (idRaw === undefined || rawText === undefined) continue;

      const id = idRaw.trim();
      const displayText = rawText.trim();

      frag.append(text.slice(last, start));

      const tip = Object.hasOwn(keywords, id) ? keywords[id] : undefined;
      frag.append(
        tip !== undefined
          ? this.createTooltip(displayText, tip.text, tip.color)
          : displayText,
      );

      last = start + full.length;
    }

    frag.append(text.slice(last));
    return frag;
  },
  /**
   * Filtra objetos para obter apenas os campos com strings para utilização de texto na interface
   * @param obj
   * @returns
   */
  onlyStrings(obj: Record<string, unknown>): Record<string, string> {
    const resultado: Record<string, string> = {};

    for (const [key, val] of Object.entries(obj)) {
      if (typeof val === "string") {
        resultado[key] = val;
      }
    }

    return resultado;
  },
  renderTabs(
    tabs: HTMLElement,
    titles: string[],
    onSelect: (i: number) => void,
  ) {
    tabs.replaceChildren();
    titles.forEach((title, i) => {
      const btn = document.createElement("button");
      btn.className = "tab-btn";
      btn.textContent = title;
      btn.addEventListener("click", () => onSelect(i));
      tabs.appendChild(btn);
    });
  },

  selectTab(tabs: HTMLElement, index: number) {
    const btn = tabs.querySelectorAll<HTMLButtonElement>("button")[index];
    if (!btn) return;
    this.activateBtn(tabs, btn);
    btn.scrollIntoView({ inline: "center", block: "nearest" });
  },

  setupSectionNav(onStep: (delta: number) => void) {
    document
      .getElementById("prev-section")
      ?.addEventListener("click", () => onStep(-1));
    document
      .getElementById("next-section")
      ?.addEventListener("click", () => onStep(1));
  },

  updateSectionNav(index: number, total: number) {
    const prev = document.getElementById(
      "prev-section",
    ) as HTMLButtonElement | null;
    const next = document.getElementById(
      "next-section",
    ) as HTMLButtonElement | null;
    if (prev) prev.disabled = index <= 0;
    if (next) next.disabled = index >= total - 1;
  },

  renderTopics(
    box: HTMLElement,
    toc: HTMLElement,
    topics: {
      id: string;
      title: string;
      body: Node;
      img?: { src: string; alt: string };
    }[],
  ) {
    box.scrollIntoView({ block: "start" });
    box.replaceChildren();
    toc.replaceChildren();
    for (const t of topics) {
      const div = document.createElement("div");
      div.className = "topic";
      div.id = t.id;

      const h2 = document.createElement("h2");
      h2.textContent = t.title;
      div.appendChild(h2);

      if (t.img) {
        const img = document.createElement("img");
        img.src = t.img.src;
        img.alt = t.img.alt;
        img.className = "topic-img";
        div.appendChild(img);
      }
      div.appendChild(t.body);
      box.appendChild(div);

      const link = document.createElement("a");
      link.href = `#${t.id}`;
      link.textContent = t.title;
      toc.appendChild(link);
    }
  },
};
