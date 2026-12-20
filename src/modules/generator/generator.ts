import { SectionPage } from "../pageBuilder/pageBuilder.js";
import { Compendium } from "../compendium/compendium.js";
import type { Form, Skill, Reference } from "../compendium/compendium.js";
import { ViewModule, ICONS } from "../view.js";

import type {
  Info,
  List,
  Section,
  SubSection,
  Species,
  CombatFunction,
} from "../compendium/compendium.js";

import type { Character } from "../compendium/compendium.js";

const buildCharacter = (): Character => {
  const ref = (id: string) => ({ id, type: "reference" as const });
  const num = (k: string) => Number(values[k]) || 0;
  return {
    id: Math.max(0, ...Compendium.characters.map((c) => c.id)) + 1,
    type: "player",
    name: values.charName ?? "",
    species: {
      ...ref(values.charSpecies ?? ""),
      ...(picks.charSpecies?.selection
        ? { selection: picks.charSpecies.selection }
        : {}),
    },
    function: ref(values.charFunction ?? ""),
    life: true,
    agility: num("charAgility"),
    resistance: num("charResistance"),
    wit: num("charWit"),
    spirit: num("charSpirit"),
    skills: (lists.charSkillList?.list ?? []).map((e) => ({
      ...ref(e.id),
      ...(e.type === "reference" && e.selection
        ? { selection: e.selection }
        : {}),
    })),
    items: (lists.charItemList?.list ?? []).map((e) =>
      qtyOf(e) > 1 ? { ...ref(e.id), quantity: qtyOf(e) } : ref(e.id),
    ),
  };
};

const downloadCharacter = () => {
  const blob = new Blob([JSON.stringify([buildCharacter()], null, 2)], {
    type: "application/json",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "characters.json";
  a.click();
  URL.revokeObjectURL(a.href);
};

/** Busca section, subSection ou list com o id dado, em qualquer profundidade da fonte. */
const findById = (src: Source, id: string): Source[] => {
  if (Array.isArray(src)) return src.flatMap((s) => findById(s, id));
  if (
    src.type !== "section" &&
    src.type !== "subSection" &&
    src.type !== "list"
  )
    return [];
  if (src.id === id) return [src];
  return src.list.flatMap((e) => findById(e as Source, id));
};

type Filter = { key: string; value: unknown };

type ListOpts = Pick<List, "id" | "title" | "headers" | "render"> & {
  type?: Info["type"];
  /** Ids de containers. Com "-" no início, exclui os elementos daquele container. */
  idFilter?: string | string[];
  /** Filtros key/value. Com value string iniciada em "-", exclui quem tem aquele valor. */
  filter?: Filter | Filter[];
};

/** Separa uma lista de strings em inclusões e exclusões (as que começam com "-"). */
const splitNeg = (list: string[]) => ({
  inc: list.filter((s) => !s.startsWith("-")),
  exc: list.filter((s) => s.startsWith("-")).map((s) => s.slice(1)),
});

/** Fonte e opções de cada lista padrão, para refazê-la com outro idFilter. */
const scopes: Record<string, { src: Source; opts: ListOpts }> = {};

/** Id, título e tipo de todo section, subSection e list dentro da fonte. */
const containers = (
  src: Source,
): { id: string; title: string; type: string }[] =>
  Array.isArray(src)
    ? src.flatMap(containers)
    : src.type === "section" || src.type === "subSection" || src.type === "list"
      ? [
          { id: src.id, title: src.title, type: src.type },
          ...src.list.flatMap((e) => containers(e as Source)),
        ]
      : [];

/** Prefixo visual por tipo de container no dropdown. */
const containerMark: Record<string, string> = {
  section: "",
  subSection: "- ",
  list: "[] ",
};

/** Filtros secundários por tipo de elemento: mostram só itens cuja `key` seja `value`. */
const typeFilters: Partial<
  Record<Info["type"], { label: string; key: string; value: unknown }[]>
> = {
  enemy: [
    { label: "Lacaios", key: "rank", value: "lackey" },
    { label: "Rivais", key: "rank", value: "rival" },
    { label: "Chefes", key: "rank", value: "boss" },
  ],
};

const matches = (e: List["list"][number], key: string, value: unknown) =>
  (Compendium.resolve(e) as Record<string, unknown>)[key] === value;

export const buildList = (src: Source, opts: ListOpts): List => {
  const { type, idFilter, filter, ...meta } = opts;
  const { inc, exc } = splitNeg([idFilter ?? []].flat());
  const filters = [filter ?? []].flat();
  // Guarda a fonte original (sem idFilter) para o dropdown refazer a lista.
  if (!idFilter) scopes[opts.id] = { src, opts };

  const scope = inc.length ? inc.flatMap((id) => findById(src, id)) : src;
  const excluded = new Set(exc.flatMap((id) => collect(findById(src, id))));

  const passes = (i: Info, f: Filter) => {
    const v = (i as Record<string, unknown>)[f.key];
    return typeof f.value === "string" && f.value.startsWith("-")
      ? String(v) !== f.value.slice(1)
      : v === f.value;
  };

  return {
    ...meta,
    type: "list",
    list: [...new Set(collect(scope))]
      .filter((i) => !excluded.has(i))
      .filter((i) => !type || i.type === type)
      .filter((i) => filters.every((f) => passes(i, f)))
      .map((i) => ({ id: i.id, type: "reference" as const })),
  };
};

const isItemList = (l: List) => scopes[l.id]?.opts.type === "item";

const qtyOf = (e: List["list"][number]) =>
  e.type === "reference" ? (e.quantity ?? 1) : 1;

const listDefs: Record<string, ListOpts & { src: () => Source }> = {
  allEnemiesList: {
    id: "allEnemiesList",
    title: "Inimigos",
    headers: ["Nome", "DIF", "⚔", "⛨"],
    render: ["name", "diff", "attack", "defense"],
    type: "enemy",
    src: () => Compendium.enemySections,
  },
  allSkillsList: {
    id: "allSkillsList",
    title: "Habilidades",
    headers: ["Nome"],
    render: ["skillName"],
    type: "skill",
    idFilter: "-basicSkills",
    src: () => Compendium.skillSections,
  },
  allItemsList: {
    id: "allItemsList",
    title: "Itens",
    headers: ["Nome", "Valor"],
    render: ["name", "value"],
    type: "item",
    src: () => Compendium.shopSections,
  },
  bossList: {
    id: "bossList",
    title: "Chefes",
    headers: ["Nome", "DIF"],
    render: ["name", "diff"],
    type: "enemy",
    filter: { key: "rank", value: "boss" },
    src: () => Compendium.enemySections,
  },
  speciesList: {
    id: "speciesList",
    title: "Espécies",
    headers: ["Espécie", "Habilidade"],
    render: ["title", "skillName"],
    type: "species",
    src: () => Compendium.skillSections,
  },
  functionList: {
    id: "functionList",
    title: "Funções",
    headers: ["Função"],
    render: ["title"],
    type: "function",
    idFilter: "-expansions",
    src: () => Compendium.skillSections,
  },
  expansionList: {
    id: "expansionList",
    title: "Funções",
    headers: ["Função"],
    render: ["title"],
    type: "function",
    idFilter: "expansions",
    src: () => Compendium.skillSections,
  },
};

export const GeneratorLists: Record<string, List> = {};

export const initGeneratorLists = () => {
  for (const [key, { src, ...opts }] of Object.entries(listDefs)) {
    const source = src();
    GeneratorLists[key] = buildList(source, opts);
    scopes[opts.id] = { src: source, opts };
  }
};

type Source = Section | SubSection | List | Info | Source[];
/** Achata qualquer fonte em Info. Referências são resolvidas pelo Compendium. */
const collect = (src: Source): Info[] =>
  Array.isArray(src)
    ? src.flatMap(collect)
    : src.type === "section" || src.type === "subSection" || src.type === "list"
      ? Compendium.flatten(src.list)
      : [src];

/** Valores preenchidos, por id do campo. */
const values: Record<string, string> = {};

const picks: Record<string, Reference> = {};

/** Lista pela chave de GeneratorLists ou por "options:<id>" (options de uma skill, item ou inimigo). */
const sourceList = (source = ""): List | undefined => {
  if (!source.startsWith("options:")) return GeneratorLists[source];
  const owner = Compendium.resolve({
    id: source.slice("options:".length),
    type: "reference",
  });
  return Compendium.listFromOptions(owner, {
    id: source,
    title: Compendium.getTitle(owner),
    headers: ["Nome", "Nome", "Nome", "Qtd."],
    render: ["name", "skillName", "title", "quantity"],
  });
};

/** Cria o campo (input ou select) e guarda o valor. Em select, o valor é o id. */
const renderField = (f: Form): Node => {
  if (f.input === "enum") {
    const select = document.createElement("select");
    select.id = `field-${f.id}`;
    select.add(new Option("—", ""));
    f.choices?.forEach((c) => select.add(new Option(c, c)));
    select.value = values[f.id] ?? "";
    select.addEventListener("change", () => {
      values[f.id] = select.value;
    });
    return select;
  }

  if (f.input === "multiselect") {
    const source = GeneratorLists[f.source ?? ""];
    const wrap = document.createElement("div");
    wrap.className = "multi-field";
    const summary = document.createElement("div");

    const refresh = () => {
      const chosen = lists[f.id]?.list ?? [];
      summary.replaceChildren();
      if (!chosen.length) return;

      const clear = iconBtn("Limpar", "Limpar", () => {
        chosen.length = 0;
        refresh();
      });

      if (source && isItemList(source)) {
        const cart = document.createElement("div");
        cart.className = "cart";
        const items = chosen.flatMap((e) => {
          const info = Compendium.resolve(e);
          return info.type === "item"
            ? [
                {
                  id: info.id,
                  name: info.name,
                  value: info.value,
                  qty: qtyOf(e),
                },
              ]
            : [];
        });
        ViewModule.renderCart(cart, items, Compendium.keywords, (i) => {
          const idx = chosen.findIndex((e) => e.id === items[i]!.id);
          const e = chosen[idx];
          if (e?.type === "reference" && qtyOf(e) > 1)
            e.quantity = qtyOf(e) - 1;
          else chosen.splice(idx, 1);
          refresh();
        });
        summary.append(cart, clear);
        return;
      }

      const sub: List = { ...(lists[f.id] as List), list: chosen };
      summary.append(
        listTable(
          sub,
          (id) =>
            iconBtn("✕", "Remover", () => {
              const i = chosen.findIndex((e) => e.id === id);
              if (i >= 0) chosen.splice(i, 1);
              refresh();
            }),
          {
            header: "Escolha",
            cell: (e) =>
              e.type === "reference" ? selectionCell(e, refresh) : null,
          },
        ),
        clear,
      );
    };
    refresh();

    wrap.append(
      iconBtn("⌕", "Ver lista", () => source && showMulti(source, f, refresh)),
      summary,
    );
    return wrap;
  }

  if (f.input === "select") {
    const list = sourceList(f.source);
    const select = document.createElement("select");
    select.id = `field-${f.id}`;
    select.add(new Option("—", ""));
    for (const entry of list?.list ?? []) {
      const info = Compendium.resolve(entry);
      select.add(new Option(Compendium.getTitle(info), info.id));
    }
    select.value = values[f.id] ?? "";
    const slot = document.createElement("div");
    slot.className = "select-slot";
    const drawSlot = () => {
      slot.replaceChildren();
      if (!select.value) {
        delete picks[f.id];
        return;
      }
      if (picks[f.id]?.id !== select.value)
        picks[f.id] = { id: select.value, type: "reference" };
      const cell = selectionCell(picks[f.id]!, drawSlot);
      if (cell) slot.append(cell);
    };
    select.addEventListener("change", () => {
      values[f.id] = select.value;
      drawSlot();
    });
    drawSlot();

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "add-btn";
    btn.innerHTML = ICONS["⌕"]!;
    btn.setAttribute("aria-label", "Ver lista");
    btn.addEventListener("click", () => list && showList(list, select, f.id));

    const wrap = document.createElement("div");
    wrap.className = "select-field";
    wrap.append(select, btn, slot);
    return wrap;
  }

  const input = document.createElement("input");
  input.type = f.input ?? "text";
  input.id = `field-${f.id}`;

  if (f.input === "number") {
    if (f.min !== undefined) input.min = String(f.min);
    if (f.max !== undefined) input.max = String(f.max);
    if (f.default !== undefined) values[f.id] ??= String(f.default);
  }

  input.value = values[f.id] ?? "";
  input.addEventListener("input", () => {
    values[f.id] = input.value;
  });
  if (f.input === "number") {
    // Ao sair do campo, limita o valor ao intervalo
    input.addEventListener("change", () => {
      const n = Math.min(
        f.max ?? Infinity,
        Math.max(f.min ?? -Infinity, Number(input.value) || f.min || 0),
      );
      input.value = values[f.id] = String(n);
    });
  }
  return input;
};

export const GeneratorModule = new SectionPage({
  partial: `${import.meta.env.BASE_URL}generator.html`,
  getSections: () => {
    initGeneratorLists();
    return Compendium.generatorSections;
  },
  renderForm: renderField,
  onRender: (box) => {
    const toc = document.getElementById("toc");
    if (toc) {
      toc.replaceChildren();
      toc.classList.add("area-info");
      toc.hidden = true;
    }
    if (GeneratorModule.selected.id === "characterGenerator") {
      const save = iconBtn("Salvar personagem", "Salvar", () => {
        Compendium.saveCharacter(buildCharacter());
        save.textContent = "Salvo ✓";
      });
      const btn = iconBtn("Exportar .json", "Exportar", downloadCharacter);

      const actions = document.createElement("div");
      actions.className = "form-actions";
      actions.append(save, btn);
      box.append(actions);
    }
  },
});

/** Mostra a lista na coluna da direita (#toc), com um botão por linha que seleciona o item no select. */
const showList = (list: List, select: HTMLSelectElement, field: string) =>
  openFiltered(list, (visible) =>
    listTable(visible, (id) =>
      iconBtn("+", "Selecionar", () => {
        select.value = id;
        select.dispatchEvent(new Event("change"));
      }),
    ),
  );

const showMulti = (source: List, f: Form, refresh: () => void) => {
  const chosen = (lists[f.id] ??= { ...source, id: f.id, list: [] });
  const add = (id: string) => {
    const found = chosen.list.find((e) => e.id === id);
    if (!found) chosen.list.push({ id, type: "reference" });
    else if (found.type === "reference" && isItemList(source))
      found.quantity = qtyOf(found) + 1;
    refresh();
  };

  openFiltered(source, (visible) => {
    const body = document.createElement("div");
    const all = document.createElement("button");
    all.type = "button";
    all.className = "add-btn";
    all.textContent = "Adicionar todos";
    all.addEventListener("click", () => visible.list.forEach((e) => add(e.id)));
    body.append(
      ...(isItemList(source) ? [] : [all]),
      listTable(visible, (id) => iconBtn("+", "Adicionar", () => add(id))),
    );
    return body;
  });
};
/** Sublistas escolhidas nos campos multiselect, por id do campo. */
const lists: Record<string, List> = {};

/** Tabela da lista com uma coluna de botões; `action` cria o botão de cada linha. */
const listTable = (
  list: List,
  action: (id: string) => HTMLButtonElement | null,
  extra?: { header: string; cell: (e: List["list"][number]) => Node | null },
) => {
  const table = Compendium.toGuideTable(list);
  const body = ViewModule.renderTable(
    ["", ...table.headers],
    table.content.map((row) => ["", ...row]),
    Compendium.keywords,
  );
  body.tBodies[0]?.querySelectorAll("tr").forEach((tr, i) => {
    const id = list.list[i]?.id;
    const btn = id ? action(id) : null;
    if (btn) tr.cells[0]?.append(btn);
  });
  if (extra) {
    const cells = list.list.map((e) => extra.cell(e));
    if (cells.some(Boolean)) {
      const th = document.createElement("th");
      th.textContent = extra.header;
      body.tHead?.rows[0]?.append(th);
      body.tBodies[0]?.querySelectorAll("tr").forEach((tr, i) => {
        tr.insertCell().append(cells[i] ?? "");
      });
    }
  }
  return body;
};

const iconBtn = (text: string, label: string, onClick: () => void) => {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "add-btn";
  if (ICONS[text]) btn.innerHTML = ICONS[text];
  else btn.textContent = text;
  btn.setAttribute("aria-label", label);
  btn.addEventListener("click", onClick);
  return btn;
};

const openPanel = (id: string, title: string, body: Node) => {
  const toc = document.getElementById("toc");
  if (!toc) return;
  toc.hidden = false;
  toc.classList.add("list-panel");
  ViewModule.renderTopics(toc, document.createElement("nav"), [
    { id: `list-${id}`, title, body },
  ]);
};

/** Abre o painel com um dropdown de filtro acima do conteúdo. */
const openFiltered = (list: List, render: (visible: List) => Node) => {
  const scope = scopes[list.id];
  const orig = splitNeg([scope?.opts.idFilter ?? []].flat());
  const ids = (id: string) =>
    scope ? containers(findById(scope.src, id)).map((c) => c.id) : [];
  const allowed = orig.inc.length ? new Set(orig.inc.flatMap(ids)) : undefined;
  const blocked = new Set(orig.exc.flatMap(ids));
  const scoped = (id: string) =>
    buildList(scope!.src, {
      ...scope!.opts,
      idFilter: [id, ...orig.exc.map((e) => `-${e}`)],
    });
  const body = document.createElement("div");
  const content = document.createElement("div");
  let idFilter: string | undefined;
  let extra: { key: string; value: unknown } | undefined;

  const show = () => {
    let visible = scope && idFilter ? scoped(idFilter) : list;
    if (extra) {
      const { key, value } = extra;
      visible = {
        ...visible,
        list: visible.list.filter((e) => matches(e, key, value)),
      };
    }
    content.replaceChildren(render(visible));
  };

  const keyOf = (l: List) =>
    l.list
      .map((e) => e.id)
      .sort()
      .join("|");
  const seen = new Set([keyOf(list)]);

  const options = scope
    ? [...new Map(containers(scope.src).map((c) => [c.id, c])).values()].filter(
        (c) => {
          if ((allowed && !allowed.has(c.id)) || blocked.has(c.id))
            return false;
          const key = keyOf(scoped(c.id));
          if (!key || seen.has(key)) return false;
          seen.add(key);
          return true;
        },
      )
    : [];
  if (options.length) {
    const sel = document.createElement("select");
    sel.add(new Option("Todos", ""));
    options.forEach((c) =>
      sel.add(
        new Option((containerMark[c.type] ?? "") + (c.title || c.id), c.id),
      ),
    );
    sel.addEventListener("change", () => {
      idFilter = sel.value || undefined;
      show();
    });

    body.append(sel);
  }

  // Filtros secundários do tipo da lista; só os que têm ao menos um item.
  const extras = (typeFilters[scope?.opts.type as Info["type"]] ?? []).filter(
    (f) => list.list.some((e) => matches(e, f.key, f.value)),
  );
  if (extras.length) {
    const sel = document.createElement("select");
    sel.add(new Option("Todos", ""));
    extras.forEach((f, i) => sel.add(new Option(f.label, String(i))));
    sel.addEventListener("change", () => {
      extra = sel.value ? extras[Number(sel.value)] : undefined;
      show();
    });
    body.append(sel);
  }

  body.append(content);
  show();
  openPanel(list.id, list.title, body);
};

/** Controle de seleção de uma habilidade escolhida: dropdown (escolha única) ou botão que abre as opções no painel (múltipla). */
const selectionCell = (entry: Reference, refresh: () => void): Node | null => {
  const info = Compendium.resolve({ id: entry.id, type: "reference" });
  if (
    info.type !== "skill" &&
    info.type !== "species" &&
    info.type !== "function"
  )
    return null;
  const groups = getChoices(info);
  if (!groups.length) return null;

  const max = info.select?.max ?? 1;
  const current = () => [entry.selection ?? []].flat();
  const save = (ids: string[]) => {
    if (!ids.length) delete entry.selection;
    else entry.selection = ids.length === 1 ? ids[0]! : ids;
  };

  const wrap = document.createElement("div");
  for (const g of groups) {
    if (max <= 1) {
      const sel = document.createElement("select");
      sel.add(new Option("—", ""));
      g.forEach((o) => sel.add(new Option(o.label, o.id)));
      sel.value = g.find((o) => current().includes(o.id))?.id ?? "";
      sel.addEventListener("change", () => {
        const others = current().filter((id) => !g.some((o) => o.id === id));
        save(sel.value ? [...others, sel.value] : others);
      });
      wrap.append(sel);
      continue;
    }

    const open = () => {
      const body = document.createElement("div");
      const draw = () => {
        const ids = current();
        const table = ViewModule.renderTable(
          ["", `Nome (${ids.length}/${max})`],
          g.map((o) => ["", o.label]),
          Compendium.keywords,
        );
        table.tBodies[0]?.querySelectorAll("tr").forEach((tr, i) => {
          const o = g[i]!;
          const on = ids.includes(o.id);
          tr.cells[0]?.append(
            iconBtn(on ? "✓" : "+", on ? "Remover" : "Selecionar", () => {
              if (on) save(ids.filter((id) => id !== o.id));
              else if (ids.length < max) save([...ids, o.id]);
              draw();
              refresh();
            }),
          );
        });
        body.replaceChildren(table);
      };
      draw();
      openPanel(`choice-${entry.id}`, info.skillName ?? entry.id, body);
    };

    const chosen = g.filter((o) => current().includes(o.id));
    const label = document.createElement("span");
    label.textContent = chosen.map((o) => o.label).join(", ");
    wrap.append(iconBtn("⌕", "Escolher", open), label);
  }
  return wrap;
};
export const getChoices = (
  skill: Skill | Species | CombatFunction,
  parent?: Info,
): { id: string; label: string }[][] => {
  if (!skill.select) return [];
  const { type, idFilter, filter } = skill.select;

  if (type === "parent" || type === "self")
    return [
      Compendium.choicesOf(type === "self" ? skill : parent).map((g) => ({
        id: g[0]!.id,
        label: g
          .map((o) => Compendium.getTitle(Compendium.resolve(o)))
          .join(" + "),
      })),
    ];
  const sources = {
    skill: Compendium.skillSections,
    item: Compendium.shopSections,
    enemy: Compendium.enemySections,
    option: Compendium.allSections,
    guideText: Compendium.allSections,
  };

  return [idFilter].flat().map((f) =>
    buildList(sources[type], {
      id: `choice-${skill.id}`,
      title: skill.skillName ?? "",
      headers: ["Nome"],
      render: [
        type === "skill"
          ? "skillName"
          : type === "guideText"
            ? "title"
            : "name",
      ],
      type,
      ...(f ? { idFilter: f } : {}),
      ...(filter ? { filter } : {}),
    })
      .list.filter((e) => e.id !== skill.id)
      .map((e) => {
        const info = Compendium.resolve(e);
        return { id: info.id, label: Compendium.getTitle(info) };
      }),
  );
};
