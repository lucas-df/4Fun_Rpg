import { SectionPage } from "../pageBuilder/pageBuilder.js";
import { Compendium } from "../compendium/compendium.js";
import type { Form, Skill } from "../compendium/compendium.js";
import { ViewModule } from "../view.js";

import type {
  Info,
  List,
  Section,
  SubSection,
  Species,
  CombatFunction,
} from "../compendium/compendium.js";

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

export const GeneratorLists = {
  allEnemiesList: undefined as unknown as List,
  allSkillsList: undefined as unknown as List,
  allItemsList: undefined as unknown as List,

  bossList: undefined as unknown as List,
  speciesList: undefined as unknown as List,
  enemyList: undefined as unknown as List,

  init() {
    this.allEnemiesList = buildList(Compendium.enemySections, {
      id: "allEnemiesList",
      title: "Inimigos",
      headers: ["Nome", "DIF", "⚔", "⛨"],
      render: ["name", "diff", "attack", "defense"],
      type: "enemy",
    });

    this.allSkillsList = buildList(Compendium.skillSections, {
      id: "allSkillsList",
      title: "Habilidades",
      headers: ["Nome"],
      render: ["skillName"],
      type: "skill",
    });

    this.allItemsList = buildList(Compendium.shopSections, {
      id: "allItemsList",
      title: "Itens",
      headers: ["Nome", "Valor"],
      render: ["name", "value"],
      type: "item",
    });

    this.bossList = buildList(Compendium.enemySections, {
      id: "bossList",
      title: "Chefes",
      headers: ["Nome", "DIF"],
      render: ["name", "diff"],
      type: "enemy",
      filter: { key: "rank", value: "boss" },
    });

    this.speciesList = buildList(Compendium.skillSections, {
      id: "speciesList",
      title: "Espécies",
      headers: ["Espécie", "Habilidade"],
      render: ["title", "skillName"],
      type: "species",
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

/** Valores preenchidos, por id do campo. */
const values: Record<string, string> = {};

/** Lista pela chave de GeneratorLists ou por "options:<id>" (options de uma skill, item ou inimigo). */
const sourceList = (source = ""): List | undefined => {
  if (!source.startsWith("options:"))
    return (GeneratorLists as Record<string, unknown>)[source] as
      | List
      | undefined;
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
    const source = sourceList(f.source);
    const wrap = document.createElement("div");
    wrap.className = "multi-field";
    const summary = document.createElement("div");

    const refresh = () => {
      const chosen = lists[f.id]?.list ?? [];
      summary.replaceChildren();
      if (!chosen.length) return;

      const sub: List = { ...(lists[f.id] as List), list: chosen };

      const clear = iconBtn("Limpar", "Limpar", () => {
        chosen.length = 0;
        refresh();
      });
      clear.style.width = "auto";
      clear.style.padding = "0 10px";

      summary.append(
        listTable(sub, (id) =>
          iconBtn("✕", "Remover", () => {
            const i = chosen.findIndex((e) => e.id === id);
            if (i >= 0) chosen.splice(i, 1);
            refresh();
          }),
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
    select.addEventListener("change", () => {
      values[f.id] = select.value;
    });

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "add-btn";
    btn.textContent = "⌕";
    btn.setAttribute("aria-label", "Ver lista");
    btn.addEventListener("click", () => list && showList(list, select, f.id));

    const wrap = document.createElement("div");
    wrap.className = "select-field";
    wrap.append(select, btn);
    return wrap;
  }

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
  onRender: () => {
    const toc = document.getElementById("toc");
    if (!toc) return;
    toc.replaceChildren();
    toc.classList.add("area-info");
    toc.hidden = true;
  },
});

/** Mostra a lista na coluna da direita (#toc), com um botão por linha que seleciona o item no select. */
const showList = (list: List, select: HTMLSelectElement, field: string) =>
  openFiltered(list, (visible) =>
    listTable(visible, (id) =>
      iconBtn("+", "Selecionar", () => {
        select.value = id;
        values[field] = id;
      }),
    ),
  );

const showMulti = (source: List, f: Form, refresh: () => void) => {
  const chosen = (lists[f.id] ??= { ...source, id: f.id, list: [] });
  const add = (id: string) => {
    if (!chosen.list.some((e) => e.id === id))
      chosen.list.push({ id, type: "reference" });
    refresh();
  };

  openFiltered(source, (visible) => {
    const body = document.createElement("div");
    const all = document.createElement("button");
    all.type = "button";
    all.className = "add-btn";
    all.textContent = "Adicionar todos";
    all.style.width = "auto";
    all.style.padding = "0 10px";
    all.addEventListener("click", () => visible.list.forEach((e) => add(e.id)));
    body.append(
      all,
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
  return body;
};

const iconBtn = (text: string, label: string, onClick: () => void) => {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "add-btn";
  btn.textContent = text;
  btn.setAttribute("aria-label", label);
  btn.addEventListener("click", onClick);
  return btn;
};

const openPanel = (list: List, body: Node) => {
  const toc = document.getElementById("toc");
  if (!toc) return;
  toc.hidden = false;
  toc.classList.add("list-panel");
  ViewModule.renderTopics(toc, document.createElement("nav"), [
    { id: `list-${list.id}`, title: list.title, body },
  ]);
};

/** Abre o painel com um dropdown de filtro acima do conteúdo. */
const openFiltered = (list: List, render: (visible: List) => Node) => {
  const scope = scopes[list.id];
  const body = document.createElement("div");
  const content = document.createElement("div");
  let idFilter: string | undefined;
  let extra: { key: string; value: unknown } | undefined;

  const show = () => {
    let visible =
      scope && idFilter
        ? buildList(scope.src, { ...scope.opts, idFilter })
        : list;
    if (extra) {
      const { key, value } = extra;
      visible = {
        ...visible,
        list: visible.list.filter((e) => matches(e, key, value)),
      };
    }
    content.replaceChildren(render(visible));
  };

  const options = scope
    ? [...new Map(containers(scope.src).map((c) => [c.id, c])).values()].filter(
        (c) =>
          buildList(scope.src, { ...scope.opts, idFilter: c.id }).list.length >
          0,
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
  openPanel(list, body);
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
