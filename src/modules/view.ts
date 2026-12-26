//Contém as funções para manipulação de DOM e elementos HTML
import type { Keywords, Section } from "./compendium/compendium.js";

/**
 * Injeta um fragmento HTML (partial) em um elemento da página.
 * - partialPath: caminho do .html, relativo à URL da página (index.html), não ao arquivo .ts
 * - targetId: id do elemento que recebe o HTML
 * - Substitui TODO o conteúdo anterior do alvo (innerHTML)
 * - Retorna o elemento alvo, para o chamador (módulo) manipular o conteúdo recém-inserido
 * - Lança erro se o alvo não existir ou se o fetch falhar
 */

/**Função para inserir um html parcial no conteúdo da pagina index */
const PAGE_KEY = "currentPage";

const svg = (d: string) =>
  `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`;

/** Ícones de botão, com o mesmo traço. A chave é o texto usado em iconBtn. */
export const ICONS: Record<string, string> = {
  "⌕": svg("M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10ZM11 11l3.5 3.5"),
  "✕": svg("M3.5 3.5l9 9M12.5 3.5l-9 9"),
  "+": svg("M8 3v10M3 8h10"),
  "✓": svg("M3 8.5l3.5 3.5L13 4.5"),
  "⤢": svg("M9.5 2.5h4v4M13.5 2.5L9 7M6.5 13.5h-4v-4M2.5 13.5L7 9"),
};

/** Índices das áreas seguintes de cada área, ligadas por depth. */
const childrenOf = (
  level: { branch: number; depth: number; path: { ways: number } }[],
): number[][] => {
  const at = (branch: number, depth: number) =>
    level.findIndex((a) => a.branch === branch && a.depth === depth);

  // Continuação no mesmo branch
  const children = level.map((a) => {
    const next = at(a.branch, a.depth + 1);
    return a.path.ways && next >= 0 ? [next] : [];
  });

  // Cada início de branch é ligado a uma bifurcação livre no depth anterior
  level.forEach((a, i) => {
    if (a.depth === 0 || at(a.branch, a.depth - 1) >= 0) return;
    const fork = level.findIndex(
      (b, j) => b.depth === a.depth - 1 && children[j]!.length < b.path.ways,
    );
    if (fork >= 0) children[fork]!.push(i);
  });
  return children;
};

const encounters = [
  "uniqueEncounter",
  "creatureHazard",
  "ambientHazard",
  "blockedPassage",
  "trap",
];

/** Aplica ao botão do mapa as classes visuais da área. */
export const markArea = (
  btn: HTMLButtonElement,
  area: {
    wild: boolean;
    exit: boolean;
    content: string[];
    path: { id: string };
  },
) => {
  btn.classList.toggle("exit", area.exit);
  btn.classList.toggle("wild", area.wild);
  btn.classList.toggle("combat", area.content.includes("combat"));
  btn.classList.toggle(
    "encounter",
    area.content.some((c) => encounters.includes(c)),
  );
  btn.classList.toggle("special", area.path.id === "special");
};

export const ViewModule = {
  currentPage: localStorage.getItem(PAGE_KEY) ?? "guide",
  sidebar: document.getElementById("sidebar") as HTMLElement,
  sidebarToggle: document.getElementById("toggle") as HTMLButtonElement,
  /**
   * Regex dos sinalizadores. Cada alternativa captura grupos diferentes:
   *  - Grupo 1 e 2: [[id:texto]]  → id da dica e texto exibido
   *  - Grupo 3:     **texto**     → negrito
   *  - Grupo 4:     *texto*       → itálico
   * Flags: g = todas as ocorrências; s = "." também casa quebras de linha.
   * Ordem importa: "**" vem antes de "*" para não ser lido como dois itálicos.
   */
  TOKEN:
    /\[\[\s*"?([^"\]|]+?)"?\s*:\s*"?([^\]]+?)"?\s*\]\]|\*\*(.+?)\*\*|\*(.+?)\*/gs,

  init(onChange: (page: string) => void) {
    this.sidebarControl(onChange);
    const saved = document.querySelector<HTMLButtonElement>(
      `.page-btn[data-page="${this.currentPage}"]:not(.inactive)`,
    );
    if (saved) this.activateBtn(this.sidebar, saved);
  },

  /**
   * Gera eventos de controle de Visualização da Barra lateral
   */
  sidebarControl(onChange: (page: string) => void) {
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

    pageBtns.forEach((btn) => {
      btn.addEventListener("click", () => this.setPage(btn, onChange));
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
  /**
   * Muda a página ativa a partir do botão .page-btn clicado.
   * Atualiza currentPage, marca o botão como ativo e chama onChange com o data-page.
   */
  setPage(btn: HTMLButtonElement, onChange: (page: string) => void) {
    const page = btn.dataset.page;
    if (!page || page === this.currentPage) return;
    this.currentPage = page;
    localStorage.setItem(PAGE_KEY, page);
    this.activateBtn(this.sidebar, btn);
    onChange(page);
  },
  async renderPartialPage(partialPath: string): Promise<HTMLElement> {
    const target = document.getElementById("content");
    if (!target) throw new Error(`Elemento não encontrado`);

    const response = await fetch(partialPath);
    if (!response.ok) throw new Error(`Falha ao carregar ${partialPath}`);
    target.innerHTML = await response.text();

    const tabs = target.querySelector("#tabs");
    if (tabs) {
      const col = document.createElement("div");
      col.className = "tabs-col";
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "tab-btn tabs-toggle";
      toggle.setAttribute("aria-label", "Mostrar ou ocultar seções");
      toggle.addEventListener("click", () => col.classList.toggle("closed"));
      tabs.replaceWith(col);
      col.append(toggle, tabs);
    }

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

  updateSectionNav(
    index: number,
    total: number,
    prevId = "prev-section",
    nextId = "next-section",
  ) {
    const prev = document.getElementById(prevId) as HTMLButtonElement | null;
    const next = document.getElementById(nextId) as HTMLButtonElement | null;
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
      subTitle?: string;
      subText?: Node;
      mark?: string;
    }[],
  ) {
    box.scrollIntoView({ block: "start" });
    box.replaceChildren();
    toc.replaceChildren();
    let lastSub: string | undefined;
    let group: HTMLElement | null = null;

    for (const t of topics) {
      if (t.subTitle !== lastSub) {
        lastSub = t.subTitle;
        group = null;
        if (t.subTitle) {
          group = document.createElement("div");
          group.className = "sub-group";
          box.appendChild(group);

          const h3 = document.createElement("h3");
          h3.className = "sub-title";
          h3.textContent = t.subTitle;
          group.appendChild(h3);

          h3.id = `sub-${t.id}`;
          const subLink = document.createElement("a");
          subLink.href = `#${h3.id}`;
          subLink.textContent = `- ${t.subTitle}`;
          subLink.className = "toc-sub";
          toc.appendChild(subLink);

          if (t.subText) {
            const p = document.createElement("p");
            p.className = "sub-text";
            p.appendChild(t.subText);
            group.appendChild(p);
          }
        }
      }

      const div = document.createElement("div");
      div.className = "topic";
      div.id = t.id;

      if (t.title) {
        const h2 = document.createElement("h2");
        h2.textContent = t.title;
        div.appendChild(h2);
      }

      if (t.img) {
        const img = document.createElement("img");
        img.src = t.img.src;
        img.alt = t.img.alt;
        img.className = "topic-img";
        div.appendChild(img);
      }
      div.appendChild(t.body);
      (group ?? box).appendChild(div);

      if (t.title) {
        const link = document.createElement("a");
        link.href = `#${t.id}`;
        link.textContent = (t.mark ?? "") + t.title;
        toc.appendChild(link);
      }
    }
  },

  /**
   * Grupos:
   *  1,2: [[id:texto]]  → dica
   *  3:   **texto**     → negrito
   *  4:   *texto*       → itálico
   *  5:   ~~texto~~     → riscado
   *  6,7: {cor|texto}   → texto colorido
   */
  toPlain(raw: string): string {
    return raw
      .replace(
        this.TOKEN,
        (
          _m: string,
          _id?: string,
          tip?: string,
          b?: string,
          i?: string,
          s?: string,
          _color?: string,
          c?: string,
        ) => (tip ?? b ?? i ?? s ?? c ?? "").trim(),
      )
      .replace(/\s*\([^)]*\)/g, "") // remove "( ... )" e o espaço antes
      .replace(/[ \t]{2,}/g, " "); // evita espaços duplos sobrando
  },

  parseText(text: string, keywords: Keywords = {}): DocumentFragment {
    const frag = document.createDocumentFragment();
    let last = 0;

    for (const m of text.matchAll(this.TOKEN)) {
      const [full, idRaw, display, bold, italic, strike, color, colored] = m;
      const start = m.index ?? 0;
      frag.append(text.slice(last, start));

      if (idRaw !== undefined && display !== undefined) {
        // Dica (sem alterações)
        const key = idRaw.trim();
        const info = Object.hasOwn(keywords, key) ? keywords[key] : undefined;
        if (info) {
          const span = document.createElement("span");
          span.className = "tooltip";
          span.tabIndex = 0;
          span.dataset.tip = this.toPlain(info.text);
          if (info.color && CSS.supports("color", info.color)) {
            span.style.setProperty("--tip-clr", info.color);
          }

          span.textContent = display.trim() + " " + info.icon;
          frag.append(span);
        } else {
          frag.append(display.trim());
        }
      } else {
        // Estilos: escolhe a tag e o texto interno conforme o grupo casado
        let el: HTMLElement;
        let inner: string;

        if (colored !== undefined) {
          el = document.createElement("span");
          // Cor inválida é ignorada e o texto fica sem cor
          if (color && CSS.supports("color", color.trim())) {
            el.style.color = color.trim();
          }
          inner = colored;
        } else if (strike !== undefined) {
          el = document.createElement("s");
          inner = strike;
        } else if (bold !== undefined) {
          el = document.createElement("strong");
          inner = bold;
        } else {
          el = document.createElement("em");
          inner = italic ?? "";
        }

        el.append(this.parseText(inner, keywords)); // aninhamento
        frag.append(el);
      }

      last = start + (full?.length ?? 0);
    }

    frag.append(text.slice(last));
    return frag;
  },
  renderTable(
    headers: string[],
    rows: string[][],
    keywords: Keywords = {},
  ): HTMLTableElement {
    const table = document.createElement("table");
    table.className = "topic-table";

    const head = table.createTHead().insertRow();
    for (const h of headers) {
      const th = document.createElement("th");
      th.append(this.parseText(h, keywords));
      head.appendChild(th);
    }

    const body = table.createTBody();
    for (const row of rows) {
      const tr = body.insertRow();
      for (const cell of row) {
        tr.insertCell().append(this.parseText(cell, keywords));
      }
    }
    return table;
  },

  renderDungeonMap<
    T extends {
      id: number;
      depth: number;
      branch: number;
      exit: boolean;
      path: { id: string; ways: number };
      wild: boolean;
      content: string[];
    },
  >(
    box: HTMLElement,
    map: T[][],
    onSelect: (area: T) => void,
    onRegenerate?: (floors: number[]) => T[][],
  ) {
    box.replaceChildren();
    const wrap = document.createElement("div");
    wrap.id = "dungeon-map";
    const tabs = document.createElement("div");
    tabs.className = "map-tabs";
    const viewport = document.createElement("div");
    viewport.className = "map-viewport";
    const canvas = document.createElement("div");
    canvas.className = "map-canvas";
    const nav = document.createElement("div");
    nav.className = "floor-nav";
    viewport.append(canvas, nav);
    wrap.append(tabs, viewport);
    box.appendChild(wrap);

    if (onRegenerate) {
      const button = (text: string, floors: () => number[]) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "add-btn";
        btn.textContent = text;
        btn.addEventListener("click", () => {
          const indexes = floors();
          onRegenerate(indexes).forEach((floor, i) => {
            map[indexes[i]!] = floor;
          });
          drawLevel(current);
        });
        wrap.insertBefore(btn, viewport);
      };
      button("Gerar Andar", () => [current]);
      button("Gerar Covil", () => map.map((_, i) => i));
    }

    let current = 0;
    const arrow = (id: string, label: string, text: string, delta: number) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.id = id;
      btn.textContent = text;
      btn.setAttribute("aria-label", label);
      btn.addEventListener("click", () => drawLevel(current + delta));
      return btn;
    };
    nav.append(
      arrow("prev-floor", "Andar anterior", "▲", -1),
      arrow("next-floor", "Próximo andar", "▼", 1),
    );
    this.renderTabs(
      tabs,
      map.map((_, i) => `Andar ${i + 1}`),
      (i) => drawLevel(i),
    );

    const drawLevel = (i: number) => {
      if (i < 0 || i >= map.length) return;
      current = i;
      canvas.replaceChildren();
      const level = map[i]!;
      this.selectTab(tabs, i);
      this.updateSectionNav(i, map.length, "prev-floor", "next-floor");

      const cols = Math.max(...level.map((a) => a.branch)) + 1;
      // Linha do grid = posição do id dentro do andar (mesmo id = mesma linha)
      const depths = [...new Set(level.map((a) => a.depth))].sort(
        (a, b) => a - b,
      );
      const rowOf = (a: { depth: number }) => depths.indexOf(a.depth);
      const order = [...level].sort(
        (a, b) => a.depth - b.depth || a.branch - b.branch,
      );
      const grid = document.createElement("div");
      grid.className = "map-areas";
      grid.style.gridTemplateColumns = `repeat(${cols}, auto)`;

      const NS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(NS, "svg");
      svg.classList.add("map-lines");
      grid.appendChild(svg);

      const btns: HTMLButtonElement[] = [];
      level.forEach((area, r) => {
        const btn = document.createElement("button");
        btn.className = "area-btn";
        btn.textContent = `${order.indexOf(area) + 1}`;
        btn.style.gridColumn = `${area.branch + 1}`;
        btn.style.gridRow = `${rowOf(area) + 1}`;
        btn.addEventListener("click", () => {
          this.activateBtn(grid, btn);
          onSelect(area);
        });
        grid.appendChild(btn);
        btns.push(btn);
        markArea(btn, area);
      });

      canvas.appendChild(grid);

      // Desenha após o layout, quando as posições dos botões já existem
      requestAnimationFrame(() => {
        svg.setAttribute("width", `${grid.scrollWidth}`);
        svg.setAttribute("height", `${grid.scrollHeight}`);

        const link = (a: HTMLButtonElement, b: HTMLButtonElement) => {
          const x1 = a.offsetLeft + a.offsetWidth / 2;
          const y1 = a.offsetTop + a.offsetHeight;
          const x2 = b.offsetLeft + b.offsetWidth / 2;
          const y2 = b.offsetTop;
          const midY = (y1 + y2) / 2;

          const path = document.createElementNS(NS, "polyline");
          path.setAttribute(
            "points",
            `${x1},${y1} ${x1},${midY} ${x2},${midY} ${x2},${y2}`,
          );
          svg.appendChild(path);
        };

        childrenOf(level).forEach((next, i) =>
          next.forEach((j) => link(btns[i]!, btns[j]!)),
        );
      });
    };
    drawLevel(0);
  },

  renderCart(
    box: HTMLElement,
    items: { id: string; name: string; value: number; qty: number }[],
    keywords: Keywords,
    onRemove: (index: number) => void,
    title = "Lista de Compras",
  ) {
    box.replaceChildren();
    box.hidden = items.length === 0;
    if (box.hidden) return;

    const h3 = document.createElement("h3");
    h3.textContent = title;
    const table = document.createElement("table");
    let total = 0;

    items.forEach((item, i) => {
      const subtotal = item.value * item.qty;
      total += subtotal;
      const tr = table.insertRow();
      tr.insertCell().textContent = `${item.qty}x`;
      tr.insertCell().append(
        this.parseText(`[[${item.id}:${item.name}]]`, keywords),
      );
      tr.insertCell().textContent = `${subtotal} DO`;
      const rm = document.createElement("button");
      rm.innerHTML = ICONS["✕"]!;
      rm.addEventListener("click", () => onRemove(i));
      tr.insertCell().appendChild(rm);
    });

    const totalEl = document.createElement("div");
    totalEl.className = "cart-total";
    totalEl.innerHTML = "<strong>Total</strong><strong></strong>";
    totalEl.lastElementChild!.textContent = `${total} DO`;
    box.append(h3, table, totalEl);
  },
};
