import { SectionPage } from "../pageBuilder/pageBuilder.js";
import { Compendium } from "../compendium/compendium.js";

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

export const DungeonModule = new SectionPage({
  partial: `${import.meta.env.BASE_URL}enemy.html`,
  getSections: () => Compendium.dungeonSections,
});
