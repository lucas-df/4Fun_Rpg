import { ViewModule as view, ICONS } from "../view.js";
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
      btn.innerHTML = ICONS["+"]!;
      btn.setAttribute("aria-label", "Adicionar ao carrinho");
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
    view.renderCart(box, this.cart, this.page.keywords, (i) =>
      this.removeFromCart(i),
    );
  },
};
