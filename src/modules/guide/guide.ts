import { SectionPage } from "../pageBuilder/pageBuilder.js";
import { Compendium, applyTags } from "../compendium/compendium.js";
import type {
  Character,
  Reference,
  Section,
  List,
} from "../compendium/compendium.js";
import { ViewModule as view, ICONS } from "../view.js";
export const GuideModule = new SectionPage({
  partial: `${import.meta.env.BASE_URL}guide.html`,
  getSections: () => Compendium.guideSections,
});

export const SkillsModule = new SectionPage({
  partial: `${import.meta.env.BASE_URL}skills.html`,
  getSections: () => Compendium.skillSections,
});

export const ArcaneModule = new SectionPage({
  partial: `${import.meta.env.BASE_URL}arcane.html`,
  getSections: () => Compendium.arcaneSections,
});

export const EnemyModule = new SectionPage({
  partial: `${import.meta.env.BASE_URL}enemy.html`,
  getSections: () => Compendium.enemySections,
});
import { showPicker, selectionCell } from "../generator/generator.js";

const ref = (r: Reference): Reference => ({ ...r, type: "reference" });

/** Habilidades básicas do personagem; magicAttack exige um Arcano. */
export const basicEntries = (c?: { skills: Reference[] }): Reference[] => {
  const sec = Compendium.skillSections.find((s) => s.id === "basicSkills");
  const entries: Reference[] = Compendium.flatten(sec?.list ?? [])
    .filter((i) => i.id !== "magicAttack")
    .map((i) => ({ id: i.id, type: "reference" }));

  const hasArcane = c?.skills.some(
    (s) => Compendium.resolve(ref(s)).type === "arcane",
  );
  const owned = c?.skills.some((s) => s.id === "magicAttack");
  if (hasArcane && !owned)
    entries.push({ id: "magicAttack", type: "reference" });
  return entries;
};

export const toSection = (c: Character): Section => {
  const fn = Compendium.resolve(ref(c.function));
  const fnTitle = fn.type === "function" ? fn.name : c.function.id;

  return {
    id: `character-${c.id}-info`,
    type: "section",
    name: c.name,
    list: [
      {
        id: `character-${c.id}-${c.function.id}-info`,
        type: "guideTable",
        name: `${c.name} · ${fnTitle}`,
        headers: [
          "[[agility:Agilidade]]",
          "[[resistance:Resistência]]",
          "[[wit:Astúcia]]",
          "[[spirit:Espírito]]",
        ],
        content: [[c.agility, c.resistance, c.wit, c.spirit].map(String)],
      },
      {
        id: "charSpecies",
        type: "list",
        name: "Espécie",
        headers: [],
        render: ["name", "skillName", "selectionName"],
        list: [ref(c.species)],
      },
      {
        id: "charFunction",
        type: "list",
        name: "Função",
        headers: [],
        render: ["name", "skillName"],
        list: [ref(c.function)],
      },
      {
        id: "charSkills",
        type: "list",
        name: "Habilidades",
        headers: ["Habilidade", "Tags"],
        render: ["skillName", "tags", "selectionName"],
        list: c.skills.map(ref),
      },
      {
        id: "charItems",
        type: "list",
        name: "Itens",
        headers: ["Item", "Qtd."],
        render: ["name", "quantity"],
        list: c.items.map((item) => {
          const entry = {
            ...Compendium.resolve(ref(item)),
            quantity: item.quantity ?? 1,
          };
          return entry;
        }),
      },
    ],
  };
};

/** Botão em cada linha que mostra a descrição apenas daquela entrada. */
const addRowExpand = (table: HTMLTableElement, entries: List["list"]) => {
  table.querySelectorAll<HTMLTableRowElement>("tbody tr").forEach((tr, i) => {
    let detail: HTMLTableRowElement | undefined;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "add-btn";
    btn.innerHTML = ICONS["⤢"]!;
    btn.style.cssText =
      "float:left;height:20px;min-width:20px;padding:0;margin-right:6px";
    btn.setAttribute("aria-label", "Expandir descrição");
    btn.addEventListener("click", () => {
      if (detail) {
        detail.remove();
        detail = undefined;
        return;
      }
      const info = Compendium.resolve(entries[i]!);
      detail = document.createElement("tr");
      detail.className = "row-detail";
      const cell = detail.insertCell();
      cell.colSpan = tr.cells.length;
      // Sobrepõe o alinhamento e o nowrap das tabelas do painel
      cell.style.cssText = "text-align:left;white-space:pre-line;width:auto";
      cell.append(
        view.parseText(
          Compendium.getFullDescription(info),
          Compendium.keywords,
        ),
      );
      tr.after(detail);
    });
    tr.cells[0]?.prepend(btn);
  });
};

/** Janela colapsável com as habilidades básicas, no lugar do TOC. */
const basicSkillsPanel = (toc: HTMLElement, c?: Character) => {
  const sec = Compendium.skillSections.find((s) => s.id === "basicSkills");
  if (!sec) return;
  const list: List = {
    id: "basicSkillsPanel",
    type: "list",
    name: "Habilidades Básicas",
    headers: ["Habilidade", "Tags"],
    render: ["skillName", "tags"],
    list: basicEntries(c),
  };

  const t = Compendium.toGuideTable(list);
  const table = view.renderTable(t.headers, t.content, Compendium.keywords);

  addRowExpand(table, list.list);

  const full = document.createElement("div");
  full.hidden = true;
  for (const entry of list.list) {
    const info = Compendium.resolve(entry);
    const topic = document.createElement("div");
    topic.className = "topic";
    const title = document.createElement("h2");
    title.textContent = Compendium.getTitle(info);
    topic.append(
      title,
      view.parseText(Compendium.getFullDescription(info), Compendium.keywords),
    );
    full.append(topic);
  }

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "add-btn";
  btn.innerHTML = ICONS["⤢"]!;
  btn.setAttribute("aria-label", "Expandir habilidades básicas");
  btn.addEventListener("click", () => {
    full.hidden = !full.hidden;
    table.hidden = !full.hidden;
  });

  const title = document.createElement("h2");
  title.textContent = list.name;
  title.classList.add("has-add");
  title.append(btn);

  const wrap = document.createElement("div");
  wrap.className = "topic";
  wrap.append(title, table, full);

  toc.classList.add("side-panel");
  toc.replaceChildren(wrap);
};

type Flag = "used" | "equipped";

const usedCheck = (storageKey: string, flag: Flag = "used") => {
  const check = document.createElement("input");
  check.type = "checkbox";
  check.className = `${flag}-check`;
  const key = `${flag}:${storageKey}`;
  check.checked = localStorage.getItem(key) === "1";
  check.addEventListener("change", () => {
    if (check.checked) localStorage.setItem(key, "1");
    else localStorage.removeItem(key);
  });
  return check;
};

/** Coluna de marcação à esquerda, salva por personagem e entrada. */
const addUsed = (
  table: HTMLTableElement,
  key: string,
  entries: List["list"],
  flag: Flag = "used",
) => {
  const th = document.createElement("th");
  th.textContent = flag === "used" ? "Usado" : "Equipado";
  th.style.width = "1%";
  table.tHead?.rows[0]?.prepend(th);

  table.tBodies[0]
    ?.querySelectorAll<HTMLTableRowElement>(":scope > tr")
    .forEach((tr, i) => {
      const cell = tr.insertCell(0);
      cell.style.textAlign = "center";
      cell.append(usedCheck(`${key}:${entries[i]!.id}`, flag));
    });
};

/** Adiciona às tabelas um botão que alterna para a descrição completa. */
export const addExpand = (box: HTMLElement, section: Section) => {
  const row = document.createElement("div");
  row.className = "table-row";
  for (const list of section.list) {
    if (Array.isArray(list) || list.type !== "list") continue;
    if (list.type !== "list") continue;
    const div = box.querySelector<HTMLElement>(`#${list.id}`);
    const table = div?.querySelector("table");
    const h2 = div?.querySelector("h2");
    if (!div || !table || !h2) continue;

    if (list.id !== "charSpecies" && list.id !== "charFunction")
      addRowExpand(table, list.list);

    if (list.id === "charSkills" || list.id === "charItems")
      addUsed(table, `${section.id}:${list.id}`, list.list);

    if (list.id === "charItems")
      addUsed(table, `${section.id}:${list.id}`, list.list, "equipped");

    const full = document.createElement("div");
    full.hidden = true;
    for (const entry of list.list) {
      const info = Compendium.resolve(entry);
      const topic = document.createElement("div");
      topic.className = "topic";
      const title = document.createElement("h2");
      title.textContent = Compendium.getTitle(info);
      topic.append(
        title,
        view.parseText(
          Compendium.getFullDescription(info),
          Compendium.keywords,
        ),
      );
      full.append(topic);
    }

    const btn = document.createElement("button");
    btn.className = "add-btn";
    btn.innerHTML = ICONS["⤢"]!;
    btn.setAttribute("aria-label", `Expandir ${list.name}`);
    btn.addEventListener("click", () => {
      full.hidden = !full.hidden;
      table.hidden = !full.hidden;
      div.classList.toggle("expanded", !full.hidden);
    });

    h2.classList.add("has-add");
    h2.append(btn);

    if (list.id === "charSpecies" || list.id === "charFunction") {
      const label = document.createElement("label");
      label.style.cssText =
        "display:flex;align-items:center;gap:4px;font-size:var(--fs-sm)";
      // Mesma chave da tabela "Habilidades" do combate
      label.append(
        "Usado",
        usedCheck(`${section.id}:charSkills:${list.list[0]!.id}`),
      );
      label.style.marginLeft = "auto"; // empurra checkbox e botão para a direita
      btn.before(label);
    }

    div.append(full);
    if (!row.isConnected) div.before(row);
    row.append(div);
  }
};

let editing = false;

const textButton = (text: string, onClick: () => void) => {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "add-btn";
  btn.textContent = text;
  btn.addEventListener("click", onClick);
  return btn;
};

/** Cabeçalho do player no mesmo formato do card de inimigo. */
export const playerHeader = (title: HTMLElement, c: Character) => {
  const fn = Compendium.resolve(ref(c.function));
  const subtitle = document.createElement("small");
  subtitle.className = "enemy-rank";
  subtitle.textContent = fn.type === "function" ? fn.name : c.function.id;
  title.textContent = c.name;
  title.append(subtitle);

  const topic = title.closest<HTMLElement>(".topic")!;
  topic.classList.add("creature-header");
  topic.style.setProperty("--card-clr", Compendium.getColor(fn));
};

/** Vida ao lado do nome e condições logo abaixo. */
export const addStatus = (
  title: HTMLElement,
  state: { life?: boolean | undefined; conditions?: string[] | undefined },
  save: () => void,
) => {
  const wrap = document.createElement("div");
  title.replaceWith(wrap);

  const life = document.createElement("input");
  life.type = "checkbox";
  life.checked = state.life ?? true;
  life.addEventListener("change", () => {
    state.life = life.checked;
    save();
  });
  const label = document.createElement("label");
  label.style.cssText = "display:flex;align-items:center;gap:4px";
  label.append(life, "Vida");

  const header = document.createElement("div");
  header.style.cssText = "display:flex;align-items:center;gap:16px";
  header.append(title, label);

  const line = document.createElement("div");
  line.style.cssText = "display:flex;align-items:center;gap:8px;margin-top:4px";
  const picker = document.createElement("div");
  picker.hidden = true;

  const drawIcons = () => {
    const icons = (state.conditions ?? []).map((id) => {
      const icon = view.parseText(`[[${id}:-]]`, Compendium.keywords)
        .firstElementChild as HTMLElement;
      icon.textContent = Compendium.keywords[id]?.icon ?? "";
      return icon;
    });
    line.replaceChildren(...icons, edit);
  };

  let side: HTMLElement | undefined; // nomes, no lugar dos atributos
  const close = () => {
    picker.hidden = true;
    const table =
      side?.parentElement?.querySelector<HTMLElement>(":scope > table");
    if (table) table.hidden = false;
    side?.remove();
  };

  const edit = textButton("✎", () => {
    if (!picker.hidden) return close(); // fechar sem confirmar descarta
    picker.hidden = false;
    const draft = new Set(state.conditions);
    const conditions = Compendium.flatten(
      Compendium.guideSections.find((s) => s.id === "conditions")?.list ?? [],
    );

    const names = document.createElement("div");
    names.style.cssText =
      "flex:1 1 200px;display:flex;flex-wrap:wrap;gap:4px 16px;align-content:flex-start";
    const showNames = () => {
      const selected = conditions.filter((c) => draft.has(c.id));
      names.replaceChildren(
        ...selected.map((c) =>
          view.parseText(
            `[[${c.id}:${"name" in c ? c.name : c.id}]]`,
            Compendium.keywords,
          ),
        ),
      );
      if (!selected.length) names.textContent = "Nenhuma condição";
    };
    showNames();

    const header = wrap.parentElement;
    const table = header?.querySelector<HTMLElement>(":scope > table");
    if (table) table.hidden = true;
    header?.append(names);
    side = names;

    const grid = document.createElement("div");
    grid.style.cssText =
      "display:flex;flex-wrap:wrap;gap:4px;margin:8px 0;max-width:420px";
    conditions.forEach((c) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tab-btn";
      btn.style.cssText =
        "width:36px;height:36px;margin:0;padding:0;text-align:center;font-size:1.1rem";
      btn.textContent = Compendium.getIcon(c);
      btn.style.color = Compendium.getColor(c);
      btn.title = view.toPlain(Compendium.keywords[c.id]?.text ?? c.id);
      btn.setAttribute("aria-label", Compendium.getTitle(c).trim());

      const paint = () => {
        btn.style.background = draft.has(c.id) ? "lightblue" : "";
        btn.setAttribute("aria-pressed", String(draft.has(c.id)));
      };
      btn.addEventListener("click", () => {
        if (!draft.delete(c.id)) draft.add(c.id);
        paint();
        showNames();
      });
      paint();
      grid.append(btn);
    });

    picker.replaceChildren(
      grid,
      textButton("Confirmar", () => {
        state.conditions = [...draft];
        save();
        close();
        drawIcons();
      }),
    );
  });
  edit.setAttribute("aria-label", "Editar condições");

  drawIcons();
  wrap.append(header, line, picker);
};

/** Salva e redesenha a ficha, mantendo o painel aberto e a rolagem. */
const refreshCharacter = (c: Character) => {
  Compendium.updateCharacter(c);
  const toc = document.getElementById("toc")!;
  const picking = !!toc.querySelector('[id^="list-"]');
  const panel = [...toc.childNodes];
  const y = window.scrollY;
  CharacterModule.content[CharacterModule.index] = toSection(c);
  CharacterModule.selectSection(CharacterModule.index);
  if (picking) toc.replaceChildren(...panel);
  window.scrollTo({ top: y, behavior: "instant" });
};

const addEdit = (box: HTMLElement, c: Character) => {
  const toggle = document.createElement("input");
  toggle.type = "checkbox";
  toggle.setAttribute("role", "switch");
  toggle.checked = editing;
  toggle.addEventListener("change", () => {
    editing = toggle.checked;
    CharacterModule.selectSection(CharacterModule.index);
  });
  const label = document.createElement("label");
  label.className = "log-switch";
  label.style.position = "static";
  label.append(toggle, "Edit");
  box.prepend(label);
  if (!editing) return;

  const remove = (listId: "charSkills" | "charItems", i: number) => {
    const list = listId === "charSkills" ? c.skills : c.items;
    const entry = list[i]!;
    if ((entry.quantity ?? 1) > 1) entry.quantity!--;
    else {
      list.splice(i, 1);
      localStorage.removeItem(
        `used:character-${c.id}-info:${listId}:${entry.id}`,
      );

      localStorage.removeItem(
        `equipped:character-${c.id}-info:${listId}:${entry.id}`,
      );
    }
    refreshCharacter(c);
  };

  (["charSkills", "charItems"] as const).forEach((listId) => {
    box
      .querySelectorAll<HTMLTableRowElement>(`#${listId} tbody tr`)
      .forEach((tr, i) => {
        const cell = tr.insertCell();
        if (listId === "charSkills") {
          const choice = selectionCell(c.skills[i]!, () => refreshCharacter(c));
          if (choice) cell.append(choice);
        }
        cell.append(textButton("✕", () => remove(listId, i)));
      });
    box
      .querySelector(`#${listId} thead tr`)
      ?.append(document.createElement("th"));
  });

  const addSkill = textButton("Adicionar Habilidade", () =>
    showPicker("allSkillsList", (id) => {
      if (c.skills.some((s) => s.id === id)) return;
      c.skills.push({ id, type: "reference" });
      refreshCharacter(c);
    }),
  );
  const addItem = textButton("Adicionar Item", () =>
    showPicker("allItemsList", (id) => {
      const found = c.items.find((e) => e.id === id);
      if (found) found.quantity = (found.quantity ?? 1) + 1;
      else c.items.push({ id, type: "reference" });
      refreshCharacter(c);
    }),
  );
  const actions = document.createElement("div");
  actions.className = "form-actions";
  actions.append(addSkill, addItem);
  box.append(actions);
};

export const CharacterModule: SectionPage = new SectionPage({
  partial: `${import.meta.env.BASE_URL}characters.html`,
  getSections: () => Compendium.characters.map(toSection),
  onRender: (box) => {
    box.classList.add("characters");
    addExpand(box, CharacterModule.selected);

    const toc = document.getElementById("toc");

    const c = Compendium.characters.find(
      (x) => `character-${x.id}-info` === CharacterModule.selected.id,
    );

    if (toc) basicSkillsPanel(toc, c);

    const name = box.querySelector<HTMLElement>('.topic[id$="-info"] h2');
    if (c && name) {
      playerHeader(name, c);
      addStatus(name, c, () => Compendium.updateCharacter(c));
    }

    if (c) addEdit(box, c);

    if (!c || !Compendium.loadSaved().some((s) => s.id === c.id)) return;

    const del = document.createElement("button");
    del.type = "button";
    del.className = "add-btn";
    del.textContent = "Apagar personagem";
    del.hidden = !editing;
    del.classList.add("danger");
    del.addEventListener("click", () => {
      if (!confirm(`Apagar o personagem ${c.name}?`)) return;
      Compendium.deleteCharacter(c.id);
      CharacterModule.init();
    });
    // Cabeçalho: switch Edit à esquerda e apagar à direita
    const header = document.createElement("div");
    header.style.cssText =
      "display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:8px";
    header.append(box.firstElementChild!, del); // o primeiro é o switch Edit
    box.prepend(header);
  },
});
