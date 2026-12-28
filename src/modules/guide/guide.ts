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
      "height:20px;min-width:20px;padding:0;margin-right:6px;vertical-align:middle";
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
const basicSkillsPanel = (toc: HTMLElement) => {
  const sec = Compendium.skillSections.find((s) => s.id === "basicSkills");
  if (!sec) return;
  const list: List = {
    id: "basicSkillsPanel",
    type: "list",
    name: "Habilidades Básicas",
    headers: ["Habilidade", "Tags"],
    render: ["skillName", "tags"],
    list: Compendium.flatten(sec.list).map((i) => ({
      id: i.id,
      type: "reference" as const,
    })),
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

const usedCheck = (storageKey: string) => {
  const check = document.createElement("input");
  check.type = "checkbox";
  check.className = "used-check";
  check.checked = localStorage.getItem(`used:${storageKey}`) === "1";
  check.addEventListener("change", () => {
    if (check.checked) localStorage.setItem(`used:${storageKey}`, "1");
    else localStorage.removeItem(`used:${storageKey}`);
  });
  return check;
};

/** Coluna "Usado" à esquerda, salva por personagem e entrada. */
const addUsed = (
  table: HTMLTableElement,
  key: string,
  entries: List["list"],
) => {
  const th = document.createElement("th");
  th.textContent = "Usado";
  th.style.width = "1%";
  table.tHead?.rows[0]?.prepend(th);

  table.querySelectorAll<HTMLTableRowElement>("tbody tr").forEach((tr, i) => {
    const check = usedCheck(`${key}:${entries[i]!.id}`);
    const cell = tr.insertCell(0);
    cell.style.textAlign = "center";
    cell.append(check);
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

  const edit = textButton("✎", () => {
    picker.hidden = !picker.hidden;
    if (picker.hidden) return; // fechar sem confirmar descarta
    const draft = new Set(state.conditions);
    const conditions = Compendium.flatten(
      Compendium.guideSections.find((s) => s.id === "conditions")?.list ?? [],
    );
    const table = view.renderTable(
      ["", "Condição"],
      conditions.map((c) => ["", Compendium.getTitle(c)]),
    );
    table.tBodies[0]?.querySelectorAll("tr").forEach((tr, i) => {
      const id = conditions[i]!.id;
      const btn = textButton("", () => {
        if (!draft.delete(id)) draft.add(id);
        btn.innerHTML = ICONS[draft.has(id) ? "✓" : "+"]!;
      });
      btn.innerHTML = ICONS[draft.has(id) ? "✓" : "+"]!;
      tr.cells[0]!.append(btn);
    });

    const list = document.createElement("div");
    list.style.cssText = "max-height:300px;overflow:auto;margin:8px 0";
    list.append(table);
    picker.replaceChildren(
      list,
      textButton("Confirmar", () => {
        state.conditions = [...draft];
        save();
        picker.hidden = true;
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
  const panel = [...toc.childNodes];
  const y = window.scrollY;
  CharacterModule.content[CharacterModule.index] = toSection(c);
  CharacterModule.selectSection(CharacterModule.index);
  toc.replaceChildren(...panel);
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
    if (toc) basicSkillsPanel(toc);

    const c = Compendium.characters.find(
      (x) => `character-${x.id}-info` === CharacterModule.selected.id,
    );

    const name = box.querySelector<HTMLElement>('.topic[id$="-info"] h2');
    if (c && name) addStatus(name, c, () => Compendium.updateCharacter(c));

    if (c) addEdit(box, c);

    if (!c || !Compendium.loadSaved().some((s) => s.id === c.id)) return;

    const del = document.createElement("button");
    del.type = "button";
    del.className = "add-btn";
    del.textContent = "Apagar personagem";
    del.addEventListener("click", () => {
      Compendium.deleteCharacter(c.id);
      CharacterModule.init();
    });
    box.append(del);
  },
});
