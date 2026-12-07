import { ViewModule as view } from "../view.js";
import { SectionPage } from "../pageBuilder/pageBuilder.js";
import { Compendium } from "../compendium/compendium.js";

export const ShopModule = {
  cart: [] as { id: string; name: string; value: number; qty: number }[],

  page: new SectionPage({
    partial: `${import.meta.env.BASE_URL}shop.html`,
    getSections: () => Compendium.shopSections,
    onRender: (box, list) => ShopModule.addButtons(box, list),
    onInit: () => ShopModule.renderCart(),
  }),

  init() {
    return this.page.init();
  },

  addButtons(box: HTMLElement, list: ReturnType<SectionPage["flatList"]>) {
    box.querySelectorAll<HTMLElement>(".topic").forEach((div) => {
      const info = list.find((i) => i.id === div.id);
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
    const info = this.page.flatList().find((i) => i.id === id);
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
        view.parseText(`[[${item.id}:${item.name}]]`, this.page.keywords),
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
