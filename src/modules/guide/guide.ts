import { ViewModule as view } from "../view.js";
import { GuideContent } from "./guide.model.js";
import type { Guide, Section } from "./guide.model.js";

const defaultContent = {
  id: "default",
  type: "section",
  title: "Título genérico",
  list: [{
    id: "defaultContent",
    type: "guideText",
    title: "Conteudo genérico",
    text: "Texto genérico de exemplo para testar a exibição do conteúdo que falhou em carregar.",
  }],
};

export const GuideModule = {
  partial: "src/modules/guide/guide.html",
  content: [defaultContent] as Section[],
  selected: defaultContent as Section,

  async init(): Promise<void> {
    // Fluxo: 1) carrega o partial em #content  2) preenche os campos data-field
    const target = await view.renderPartialPage(this.partial);
    const load = await GuideContent.init();
    if (load) {
      this.content = load;
    }
    const tabs = document.getElementById("tabs");
    if (tabs) {
      this.content.forEach((section) => {
        const tab = document.createElement("button");
        tab.className = "tab-btn";
        tab.textContent = section.title;
        tabs.appendChild(tab);
        tab.addEventListener("click", () => {
          view.activateBtn(tabs, tab);
          this.selected = section;
          this.fillGuide()
        });
      });
    }

    // view.fillContent(target, section);
  },
  fillGuide() {
    const guideBox = document.getElementById("guide-box");
    guideBox?.replaceChildren()
    
    this.selected.list.forEach((guide) => {
      const title = document.createElement("h2");
      title.textContent = guide.title

      const text = document.createElement("p");
      text.textContent = guide.text

      const topic = document.createElement("div");
      topic.className = "topic";

      topic.appendChild(title)
      topic.appendChild(text)
      guideBox?.appendChild(topic)

    })
      
    }
  }
