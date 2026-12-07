import { SectionPage } from "../pageBuilder/pageBuilder.js";
import { Compendium } from "../compendium/compendium.js";

export const SkillsModule = new SectionPage({
  partial: `${import.meta.env.BASE_URL}skills.html`,
  getSections: () => Compendium.skillSections,
});
