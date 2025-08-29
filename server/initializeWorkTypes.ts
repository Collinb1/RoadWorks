
import { storage } from "./storage";

const defaultWorkTypes = [
  {
    name: "Wegonderhoud",
    value: "wegonderhoud",
    description: "Algemeen wegonderhoud en reparaties",
    isDefault: true,
  },
  {
    name: "Asfaltering",
    value: "asfaltering", 
    description: "Asfalteringswerkzaamheden",
    isDefault: true,
  },
  {
    name: "Riolering",
    value: "riolering",
    description: "Rioleringswerkzaamheden en waterafvoer",
    isDefault: true,
  },
  {
    name: "Kabels en Leidingen",
    value: "kabels_en_leidingen",
    description: "Aanleg en onderhoud van kabels en leidingen",
    isDefault: true,
  },
  {
    name: "Overig",
    value: "overig",
    description: "Overige werkzaamheden",
    isDefault: true,
  },
];

export async function initializeDefaultWorkTypes() {
  try {
    console.log("🏗️ Initializing default work type categories...");
    
    // Check if categories already exist
    const existing = await storage.getWorkTypeCategories();
    if (existing.length > 0) {
      console.log("✓ Work type categories already exist, skipping initialization");
      return;
    }

    // Create default categories
    for (const workType of defaultWorkTypes) {
      await storage.createWorkTypeCategory({
        ...workType,
        createdById: null, // System created
      });
      console.log(`✓ Created work type category: ${workType.name}`);
    }

    console.log("✅ Default work type categories initialized successfully");
  } catch (error) {
    console.error("❌ Error initializing work type categories:", error);
    throw error;
  }
}
