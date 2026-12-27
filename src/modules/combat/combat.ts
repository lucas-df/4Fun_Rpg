import { SectionPage } from "../pageBuilder/pageBuilder.js";
import { Compendium } from "../compendium/compendium.js";
import type { Section } from "../compendium/compendium.js";
import { ViewModule as view, ICONS } from "../view.js";

export type Combatant = {
  type: "player" | "enemy";
  sourceId: string;
  name: string;
  group: string; // "0" ou "1"
  line: string; // "front" ou "back"
  order: number;
  tie?: number; // posição no desempate (0 age primeiro)
};

export const combatants: Combatant[] = [];

const groups: [string, string][] = [
  ["0", "Grupo 1"],
  ["1", "Grupo 2"],
];

const section: Section = {
  id: "combatSetup",
  type: "section",
  name: "Montar Combate",
  list: [],
};

const ignored = /^(sobre|habilidades)/i;

// Sections e subSections de inimigos
const enemyContainers = () =>
  Compendium.enemySections
    .filter((s) => !ignored.test(s.name))
    .flatMap((s) => [
      { id: s.id, name: s.name, list: s.list },
      ...s.list.flatMap((e) =>
        !Array.isArray(e) && e.type === "subSection" && !ignored.test(e.name)
          ? [{ id: e.id, name: `- ${e.name}`, list: e.list }]
          : [],
      ),
    ]);

const creatures = (type: string, container: string) => {
  const players = Compendium.characters
    .filter(
      (c) =>
        !combatants.some(
          (x) => x.type === "player" && x.sourceId === String(c.id),
        ),
    )
    .map((c) => ({
      type: "player" as const,
      sourceId: String(c.id),
      name: c.name,
      order: 1,
    }));

  const source =
    enemyContainers().find((c) => c.id === container)?.list ??
    Compendium.enemySections.flatMap((s) => s.list);

  const enemies = Compendium.flatten(source).flatMap((e) =>
    e.type === "enemy"
      ? [
          {
            type: "enemy" as const,
            sourceId: e.id,
            name: e.name,
            order: e.rank === "hazard" ? 0 : 1,
          },
        ]
      : [],
  );

  if (type === "player") return players;
  if (type === "enemy") return enemies;
  return [...players, ...enemies];
};

const select = (items: [string, string][], value = items[0]?.[0] ?? "") => {
  const el = document.createElement("select");
  items.forEach(([v, label]) => el.add(new Option(label, v)));
  el.value = value;
  return el;
};

const numberInput = (value: number) => {
  const el = document.createElement("input");
  el.type = "number";
  el.value = String(value);
  return el;
};

const field = (text: string, el: HTMLElement) => {
  const label = document.createElement("label");
  label.append(text, el);
  return label;
};

const button = (html: string, onClick: () => void) => {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "add-btn";
  btn.innerHTML = html;
  btn.addEventListener("click", onClick);
  return btn;
};

const d6 = () => Math.floor(Math.random() * 6) + 1;

const createLog = () => {
  const p = document.createElement("p");
  p.className = "roll-log";
  p.style.whiteSpace = "pre-wrap";
  return p;
};

const orderLog = createLog();
const diceLog = createLog();

const ranks = ["hazard", "lackey", "rival", "boss", "colossus"];

const rankValue = (c: Combatant) => {
  if (c.type !== "enemy") return 0;
  const e = Compendium.resolve({ id: c.sourceId, type: "reference" });
  return e.type === "enemy" ? ranks.indexOf(e.rank) : 0;
};

// Maior ordem, inimigos antes de players, maior rank e desempate
const byTurn = (a: Combatant, b: Combatant) =>
  b.order - a.order ||
  Number(a.type === "player") - Number(b.type === "player") ||
  rankValue(b) - rankValue(a) ||
  (a.tie ?? 0) - (b.tie ?? 0);

const breakTies = (lines: string[]) => {
  const players = combatants.filter((c) => c.type === "player");
  players.forEach((c) => delete c.tie);

  new Set(players.map((c) => c.order)).forEach((order) => {
    const pool = players.filter((c) => c.order === order);
    if (pool.length < 2) return;
    lines.push(`Desempate na ordem ${order}`);

    for (let position = 0; pool.length; position++) {
      let winner = pool[0]!;
      for (const rival of pool.slice(1)) {
        const die = d6();
        const next = die % 2 === 0 ? winner : rival;
        lines.push(
          `🎲 ${winner.name} (par) x ${rival.name} (ímpar): ${die} → ${next.name}`,
        );
        winner = next;
      }
      winner.tie = position;
      pool.splice(pool.indexOf(winner), 1);
    }
  });
};

const rollOrder = () => {
  const enemyDie = d6(); // único para todos os inimigos
  const lines = ["Ordem de turno"];
  if (combatants.some((c) => c.type === "enemy"))
    lines.push(`🎲 Inimigos d6: ${enemyDie}`);

  combatants.forEach((c) => {
    if (c.type === "player") {
      c.order = d6();
      lines.push(`🎲 ${c.name} d6: ${c.order}`);
      return;
    }
    const e = Compendium.resolve({ id: c.sourceId, type: "reference" });
    if (e.type !== "enemy") return;
    if (e.rank === "lackey") c.order = enemyDie;
    else if (e.rank === "rival") c.order = e.diff;
    else if (e.rank === "boss" || e.rank === "colossus")
      c.order = enemyDie + e.diff;
    lines.push(`${c.name}: ${c.order}`);
  });
  breakTies(lines);
  orderLog.textContent = lines.join("\n");
};

const renderGroup = (group: string, title: string) => {
  let type = "";
  let options: ReturnType<typeof creatures> = [];
  const panel = document.createElement("div");
  const list = document.createElement("div");
  const creature = document.createElement("select");
  const container = select([
    ["", "Todas as seções"],
    ...enemyContainers().map((c): [string, string] => [c.id, c.name]),
  ]);
  const containerField = field("Seção", container);
  // Avisa o renderSetup para redesenhar os dois grupos
  const changed = () =>
    panel.dispatchEvent(new Event("changed", { bubbles: true }));

  const filter = () => {
    const selected = creature.value;
    options = creatures(type, container.value);
    creature.replaceChildren(
      ...options.map((o) => new Option(o.name, o.sourceId)),
    );
    if (options.some((o) => o.sourceId === selected)) creature.value = selected;
  };
  container.addEventListener("change", filter);

  const draw = () => {
    const members = combatants.filter((c) => c.group === group).sort(byTurn);
    const table = view.renderTable(
      ["Ordem", "Criatura", "Linha", ""],
      members.map((c) => ["", c.name, "", ""]),
    );
    table.tBodies[0]?.querySelectorAll("tr").forEach((tr, i) => {
      const c = members[i]!;
      const o = numberInput(c.order);
      o.style.width = "4rem";
      o.addEventListener("change", () => {
        c.order = Number(o.value);
        delete c.tie;
        draw();
      });
      const toggle = document.createElement("input");
      toggle.type = "checkbox";
      toggle.setAttribute("role", "switch");
      toggle.checked = c.line === "front";

      const text = document.createElement("span");
      text.style.width = "3.5rem";
      const update = () =>
        (text.textContent = toggle.checked ? "Frente" : "Fundo");
      update();
      toggle.addEventListener("change", () => {
        c.line = toggle.checked ? "front" : "back";
        update();
      });

      const l = document.createElement("label");
      l.className = "log-switch";
      l.style.position = "static"; // o original é fixo no canto da tela
      l.append(toggle, text);

      tr.cells[0]!.append(o);
      tr.cells[2]!.append(l);
      tr.cells[3]!.append(
        button(ICONS["✕"]!, () => {
          combatants.splice(combatants.indexOf(c), 1);
          changed();
        }),
      );
    });
    list.replaceChildren(table);
    filter();
  };

  const add = button("Adicionar", () => {
    const o = options.find((x) => x.sourceId === creature.value);
    if (!o) return;
    let name = o.name;
    for (let n = 2; combatants.some((c) => c.name === name); n++)
      name = `${o.name} ${n}`;
    combatants.push({ ...o, name, group, line: "front" });
    changed();
  });

  // Colunas fixas e visibility mantêm o espaço reservado
  const form = document.createElement("div");
  form.className = "form-row";
  form.style.cssText =
    "display:grid;grid-template-columns:1fr 1fr auto;align-items:end;margin-bottom:12px;visibility:hidden";
  const creatureField = field("Criatura", creature);
  containerField.style.minWidth = creatureField.style.minWidth = "0";
  container.style.width = creature.style.width = "100%";
  form.append(containerField, creatureField, add);

  const typeTabs = document.createElement("div");
  typeTabs.className = "panel-tabs";
  [
    ["player", "Players"],
    ["enemy", "Inimigos"],
  ].forEach(([value, label]) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tab-btn";
    btn.textContent = label!;
    btn.addEventListener("click", () => {
      type = value!;
      view.activateBtn(typeTabs, btn);
      container.value = "";
      containerField.style.visibility = type === "enemy" ? "" : "hidden";
      form.style.visibility = "";
      filter();
    });
    typeTabs.append(btn);
  });

  const heading = document.createElement("h2");
  heading.textContent = title;
  panel.className = "topic";
  panel.append(heading, typeTabs, form, list);
  panel.addEventListener("redraw", draw);
  draw();
  return panel;
};

const renderSetup = (box: HTMLElement) => {
  const row = document.createElement("div");
  row.className = "side-row";
  row.append(...groups.map(([id, title]) => renderGroup(id, title)));

  const redraw = () =>
    [...row.children].forEach((p) => p.dispatchEvent(new Event("redraw")));
  row.addEventListener("changed", redraw);

  const roll = button("Rolar ordem", () => {
    rollOrder();
    redraw();
  });
  box.append(roll, row);
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const spinSlot = async (die: HTMLElement, value: number) => {
  const faces = [value, ...Array.from({ length: 10 }, d6)];
  const strip = document.createElement("span");
  strip.style.cssText = "display:block;white-space:pre;line-height:28px";
  strip.textContent = faces.join("\n");

  die.style.display = "block";
  die.style.overflow = "hidden";
  die.style.textAlign = "center";
  die.replaceChildren(strip);

  await strip.animate(
    [
      { transform: `translateY(-${(faces.length - 1) * 28}px)` },
      { transform: "translateY(0)" },
    ],
    { duration: 500, easing: "cubic-bezier(.2,.8,.3,1.05)", fill: "forwards" },
  ).finished;
  die.style.display = "grid"; // o textContent do showDie substitui a fita
};

const critSounds = [1, 2, 3, 4, 5, 6].map(
  (n) => new Audio(`${import.meta.env.BASE_URL}assets/sounds/crit${n}.mp3`),
);

const maxHitsSound = new Audio(
  `${import.meta.env.BASE_URL}assets/sounds/maxHits.mp3`,
);
const perfectCritSound = new Audio(
  `${import.meta.env.BASE_URL}assets/sounds/perfectCrit.mp3`,
);

let soundOn = true;

// Resolve quando o som termina (ou falha)
const play = (audio: HTMLAudioElement) =>
  new Promise<void>((resolve) => {
    if (!soundOn) return resolve();
    const copy = audio.cloneNode() as HTMLAudioElement;
    copy.onended = copy.onerror = () => resolve();
    copy.play().catch(() => resolve());
  });

let lastCrit = Promise.resolve();

// Após o sexto crítico, repete o último som
const playCrit = () => {
  lastCrit = play(critSounds[Math.min(critCount++, critSounds.length - 1)]!);
};

let critCount = 0; // críticos na rolagem atual

const showDie = async (
  area: HTMLElement,
  value: number,
  hit: boolean,
  extra: boolean,
  animate: boolean,
  slot: boolean,
  focus: boolean,
) => {
  const die = document.createElement("span");
  die.style.cssText =
    "display:grid;place-items:center;width:32px;height:32px;border:2px solid var(--border);border-radius:6px;font-weight:700;transition:transform .05s";
  if (extra) die.style.background = "var(--bg)"; // extras e explosões
  area.append(die);

  if (animate && slot) await spinSlot(die, value);
  for (let i = 1; animate && !slot && i <= 6; i++) {
    die.textContent = String(d6());
    die.style.transform = `rotate(${i * 60}deg)`;
    await sleep(50);
  }
  die.style.transform = "";
  die.textContent = String(value);
  // Destaque: acerto, crítico (6) e falha crítica (1)
  if (hit) {
    die.style.borderColor = "#3fa34d";
    die.style.boxShadow = "0 0 6px #3fa34d99";
  }
  if (value >= (focus ? 5 : 6)) {
    die.style.background = "lightgreen";
    if (animate) playCrit();
  }
  if (value === 1 && !focus) die.style.background = "lightcoral";
};

const renderDiceRoller = (box: HTMLElement) => {
  const title = document.createElement("h2");
  title.textContent = "Rolagem de d6";
  const dice = numberInput(1);
  const ca = numberInput(0);
  dice.min = "1";
  dice.max = "5";
  ca.min = "-3";
  ca.max = "3";
  dice.style.width = ca.style.width = "4rem";

  const clampCa = () => {
    const mod = Math.min(3, Math.max(-3, Math.trunc(Number(ca.value)) || 0));
    ca.value = String(mod);
    return mod;
  };
  ca.addEventListener("change", clampCa);

  const explode = document.createElement("input");
  explode.type = "checkbox";
  const result = document.createElement("div");
  result.style.cssText = "margin:12px 0;text-align:left";
  const showResult = ([hits, crits, fails]: number[] = []) => {
    const main = document.createElement("strong");
    main.style.cssText = "display:block;font-size:1.6rem;color:var(--primary)";
    main.textContent = `Acertos: ${hits ?? "–"}`;
    const detail = document.createElement("span");
    detail.style.fontSize = "1.05rem";
    detail.style.cssText = "display:flex;gap:32px;font-size:1.05rem";
    detail.append(
      ...[
        `Acertos Críticos: ${crits ?? "–"}`,
        `Falhas críticas: ${fails ?? "–"}`,
      ].map((text) =>
        Object.assign(document.createElement("span"), { textContent: text }),
      ),
    );
    result.replaceChildren(main, detail);
  };
  showResult();

  const animate = document.createElement("input");
  animate.type = "checkbox";
  animate.setAttribute("role", "switch");
  animate.checked = true;
  const animateLabel = document.createElement("label");
  animateLabel.className = "log-switch";
  animateLabel.style.position = "static";
  animateLabel.append(animate, "Animação");

  let delay = 300; // pausa entre dados, em ms
  const speed = document.createElement("div");
  speed.className = "panel-tabs";
  (
    [
      ["Normal", 300],
      ["Rápida", 50],
    ] as const
  ).forEach(([text, ms]) => {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = ms === delay ? "tab-btn active" : "tab-btn";
    tab.textContent = text;
    tab.addEventListener("click", () => {
      delay = ms;
      view.activateBtn(speed, tab);
    });
    tab.style.cssText = "padding:3px 8px;font-size:0.75rem";
    speed.append(tab);
  });

  const area = document.createElement("div");
  area.className = "form-row";
  area.style.cssText = "gap:8px;margin-top:12px";

  const extraDice = numberInput(0);
  extraDice.min = "0";
  extraDice.style.width = "4rem";

  const focus = document.createElement("input");
  focus.type = "checkbox";

  const banner = document.createElement("div");
  const announce = (text: string, color: string) => {
    const msg = document.createElement("strong");
    msg.textContent = text;
    msg.style.cssText = `display:block;margin:8px 0;text-align:center;font-size:1.3rem;color:${color}`;
    banner.append(msg);
  };

  const btn = button("Rolar", async () => {
    const count = Math.min(5, Math.max(1, Math.floor(Number(dice.value)) || 1));
    const mod = clampCa();
    dice.value = String(count);

    const bonus = Math.max(0, Math.floor(Number(extraDice.value)) || 0);
    extraDice.value = String(bonus);
    const total = count + bonus;

    const base = Array.from({ length: total }, d6);
    const rolls = [...base];
    const lines = [
      `🎲 ${count}d6 (CA ${mod}): ${base.slice(0, count).join(", ")}`,
    ];
    if (bonus) lines.push(`➕ Extras: ${base.slice(count).join(", ")}`);

    const focused = focus.checked;
    if (focused) lines.push("🎯 Foco");
    // Críticos sempre acertam, exceto com CA -3
    const minHit = focused && mod > -3 ? Math.min(4 - mod, 5) : 4 - mod;

    // O laço também percorre os dados adicionados, então um 6 extra explode
    for (let i = 0; explode.checked && i < rolls.length; i++) {
      if (rolls[i]! < (focused ? 5 : 6)) continue; // só críticos explodem
      const extra = d6();
      rolls.push(extra);
      lines.push(`💥 Explosão: ${extra}`);
    }

    btn.disabled = true; // evita rolagens sobrepostas
    area.replaceChildren();
    banner.replaceChildren();
    showResult();
    diceLog.textContent = "";
    critCount = 0; // cada rolagem começa no som 1

    for (const [i, r] of rolls.entries()) {
      if (i && animate.checked) await sleep(delay);
      // Extras começam numa nova linha; cada explosão tem a própria linha
      if ((bonus && i === count) || i === total) {
        const lineBreak = document.createElement("span");
        lineBreak.style.flexBasis = "100%";
        area.append(lineBreak);
      }
      await showDie(
        area,
        r,
        r >= minHit,
        i >= count,
        animate.checked,
        slot.checked,
        focused,
      );
    }

    // CA +3: todos acertam (1+). CA -3: nenhum acerta (7+)
    const hits = rolls.filter((r) => r >= minHit).length;
    const crits = rolls.filter((r) => r >= (focused ? 5 : 6)).length;
    const fails = focused ? 0 : rolls.filter((r) => r === 1).length;
    showResult([hits, crits, fails]);
    diceLog.textContent = lines.join("\n");

    // Toca após o último som de crítico; como o resto, só com animação
    if (hits >= count) {
      const animated = animate.checked;
      if (animated) await lastCrit;
      announce("Acertos Máximos!", "#3fa34d");
      if (animated) await play(maxHitsSound);
      if (crits >= 6) {
        if (animated) await sleep(300);
        announce("ROLAGEM PERFEITA!!!", "var(--accent)");
        if (animated) await play(perfectCritSound);
      }
    }
    btn.disabled = false;
  });

  const row = (css: string, ...items: HTMLElement[]) => {
    const div = document.createElement("div");
    div.className = "form-row";
    div.style.cssText = css;
    div.append(...items);
    return div;
  };
  const check = (text: string, input: HTMLInputElement) => {
    const label = field(text, input);
    label.style.cssText = "flex-direction:row;align-items:center";
    return label;
  };

  btn.style.cssText = "width:100%;height:36px";
  const form = row(
    "flex-direction:column;gap:10px",
    row(
      "display:grid;grid-template-columns:repeat(3,auto);justify-content:start",
      field("Dados", dice),
      field("Extras", extraDice),
      field("CA", ca),
    ),
    row("", check("Explosivos", explode), check("Foco", focus)),
    btn,
  );

  form.insertBefore(result, btn);

  box.classList.add("side-panel");
  box.hidden = false;
  speed.style.marginBottom = "0";

  const slot = document.createElement("input");
  slot.type = "checkbox";
  slot.setAttribute("role", "switch");
  slot.checked = true;
  const slotLabel = document.createElement("label");
  slotLabel.className = "log-switch";
  slotLabel.style.position = "static";
  slotLabel.append(slot, "Caça-níquel");

  animateLabel.style.flexDirection = slotLabel.style.flexDirection = "row";

  const sound = document.createElement("input");
  sound.type = "checkbox";
  sound.setAttribute("role", "switch");
  sound.checked = soundOn;
  sound.addEventListener("change", () => (soundOn = sound.checked));
  const soundLabel = document.createElement("label");
  soundLabel.className = "log-switch";
  soundLabel.style.cssText = "position:static;flex-direction:row";
  soundLabel.append(sound, "Som");

  const controls = row(
    "align-items:center;gap:12px;padding-bottom:10px;margin-bottom:12px;border-bottom:1px solid var(--border)",
    animateLabel,
    slotLabel,
    soundLabel,
    speed,
  );

  animate.addEventListener("change", () => {
    slotLabel.hidden = soundLabel.hidden = speed.hidden = !animate.checked;
  });

  box.replaceChildren(title, controls, form, area, banner, orderLog, diceLog);
};

export const CombatModule = new SectionPage({
  partial: `${import.meta.env.BASE_URL}combat.html`,
  getSections: () => [section],
  onRender: (box) => {
    renderSetup(box);
    const toc = document.getElementById("toc");
    if (toc) renderDiceRoller(toc);
  },
});
