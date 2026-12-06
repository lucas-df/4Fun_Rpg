import { ViewModule as view } from "../view.js";
import { Compendium } from "../compendium/compendium.js";
import type { Info, Keywords, Section } from "../compendium/compendium.js";

const defaultContent = {
  id: "default",
  type: "section",
  title: "Título genérico",
  list: [
    {
      id: "defaultContent",
      type: "guideText",
      title: "Conteudo genérico",
      text: "Texto genérico de exemplo para testar a exibição do conteúdo que falhou em carregar.",
    },
  ],
};

export const ShopModule = {
  partial: `${import.meta.env.BASE_URL}shop.html`,
  content: [defaultContent] as Section[],
  selected: defaultContent as Section,
  keywords: {} as Keywords,
  cart: [] as { id: string; name: string; value: number; qty: number }[],

  async init(): Promise<void> {
    // Fluxo: 1) carrega o partial em #content  2) preenche os campos data-field
    const target = await view.renderPartialPage(this.partial);
    this.content = Compendium.shopSections.length
      ? Compendium.shopSections
      : this.content;
    this.keywords = Compendium.keywords;
    const tabs = document.getElementById("tabs");
    if (tabs) {
      this.content.forEach((section, index) => {
        const tab = document.createElement("button");
        tab.className = "tab-btn";
        tab.textContent = section.title;
        tabs.appendChild(tab);

        tab.addEventListener("click", () => this.selectSection(index));
      });
    }

    const step = (d: number) =>
      this.selectSection(this.content.indexOf(this.selected) + d);
    document
      .getElementById("prev-section")
      ?.addEventListener("click", () => step(-1));
    document
      .getElementById("next-section")
      ?.addEventListener("click", () => step(1));
    this.updateSectionNav();

    this.selectSection(0);

    this.renderCart();
  },

  updateSectionNav() {
    const i = this.content.indexOf(this.selected);
    const prev = document.getElementById(
      "prev-section",
    ) as HTMLButtonElement | null;
    const next = document.getElementById(
      "next-section",
    ) as HTMLButtonElement | null;
    if (prev) prev.disabled = i <= 0;
    if (next) next.disabled = i >= this.content.length - 1;
  },

  selectSection(index: number) {
    const section = this.content[index];
    const tabs = document.getElementById("tabs");
    if (!section || !tabs) return;

    this.selected = section;
    view.selectTab(tabs, index);
    this.fillShop();
    view.updateSectionNav(index, this.content.length);
  },

  /** Lista plana de Info da seção atual, com o título da subSection de origem. */
  flatList(): (Info & { subTitle?: string; subText?: string })[] {
    return this.selected.list.flatMap((e) =>
      e.type === "subSection"
        ? e.list.map((i) => ({
            ...i,
            subTitle: e.title,
            ...(e.text ? { subText: e.text } : {}),
          }))
        : [e],
    );
  },

  fillShop() {
    const box = document.getElementById("guide-box");
    const toc = document.getElementById("toc");
    if (!box || !toc) return;

    let lastSub: string | undefined;

    view.renderTopics(
      box,
      toc,
      this.flatList().map((info) => {
        const isNewSub = info.subTitle !== lastSub;
        lastSub = info.subTitle;

        return {
          id: info.id,
          title: Compendium.getTitle(info),
          ...(info.subTitle ? { subTitle: info.subTitle } : {}),
          ...(isNewSub && info.subText
            ? { subText: view.parseText(info.subText, this.keywords) }
            : {}),
          body: view.parseText(
            Compendium.getFullDescription(info),
            this.keywords,
          ),
          ...(info.type === "guideText" && info.img
            ? {
                img: {
                  src: `${import.meta.env.BASE_URL}assets/images/${info.img}`,
                  alt: info.title,
                },
              }
            : {}),
        };
      }),
    );

    box.querySelectorAll<HTMLElement>(".topic").forEach((div) => {
      const info = this.flatList().find((i) => i.id === div.id);
      if (info?.type !== "item") return;
      const btn = document.createElement("button");
      btn.className = "add-btn";
      btn.textContent = "+";
      btn.addEventListener("click", () => this.addToCart(div.id));
      const h2 = div.querySelector("h2");
      h2?.classList.add("has-add");
      h2?.appendChild(btn);
    });
  },

  addToCart(id: string) {
    const info = this.flatList().find((i) => i.id === id);
    if (!info || info.type !== "item") return;
    const existing = this.cart.find((c) => c.id === id);
    if (existing) existing.qty++;
    else this.cart.push({ id, name: info.name, value: info.value, qty: 1 });
    this.renderCart();
  },

  removeFromCart(index: number) {
    const item = this.cart[index];
    if (!item) return;
    if (--item.qty <= 0) this.cart.splice(index, 1);
    this.renderCart();
  },

  renderCart() {
    const box = document.getElementById("cart");
    if (!box) return;
    box.replaceChildren();
    box.hidden = this.cart.length === 0;
    if (box.hidden) return;

    const title = document.createElement("h3");
    title.textContent = "Lista de Compras";
    const table = document.createElement("table");
    let total = 0;

    this.cart.forEach((item, i) => {
      const subtotal = item.value * item.qty;
      total += subtotal;
      const tr = table.insertRow();
      tr.insertCell().textContent = `${item.qty}x`;
      // [[id:texto]] gera o tooltip do item via parseText
      tr.insertCell().append(
        view.parseText(`[[${item.id}:${item.name}]]`, this.keywords),
      );
      tr.insertCell().textContent = `${subtotal} DO`;
      const rm = document.createElement("button");
      rm.textContent = "✕";
      rm.addEventListener("click", () => this.removeFromCart(i));
      tr.insertCell().appendChild(rm);
    });

    const totalEl = document.createElement("div");
    totalEl.className = "cart-total";
    totalEl.innerHTML = "<strong>Total</strong><strong></strong>";
    totalEl.lastElementChild!.textContent = `${total} DO`;

    box.append(title, table, totalEl);
  },
};
