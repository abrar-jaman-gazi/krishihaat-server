
import "dotenv/config";

import connectDB from "../config/db.js";
import Crop from "../modules/crop/crop.model.js";

const crops = [
  {
    name: "Tomato",
    slug: "tomato",
    category: "vegetables",
    description: "Fresh, locally grown tomatoes suitable for daily cooking.",
  },
  {
    name: "Potato",
    slug: "potato",
    category: "vegetables",
    description: "Quality potatoes harvested from Bangladeshi farms.",
  },
  {
    name: "Onion",
    slug: "onion",
    category: "vegetables",
    description: "Fresh onions for everyday cooking and household use.",
  },
  {
    name: "Mango",
    slug: "mango",
    category: "fruits",
    description: "Seasonal sweet mangoes harvested from local orchards.",
  },
  {
    name: "Banana",
    slug: "banana",
    category: "fruits",
    description: "Fresh bananas harvested from local Bangladeshi farms.",
  },
  {
    name: "Rice",
    slug: "rice",
    category: "grains",
    description: "Locally harvested rice from Bangladeshi agricultural fields.",
  },
  {
    name: "Lentil",
    slug: "lentil",
    category: "pulses",
    description: "Quality locally produced lentils for everyday meals.",
  },
  {
    name: "Turmeric",
    slug: "turmeric",
    category: "spices",
    description: "Freshly harvested turmeric from local agricultural farms.",
  },
];

const seedCrops = async () => {
  try {
    await connectDB();

    console.log("\nStarting crop seeding...\n");

    for (const crop of crops) {
      const result = await Crop.updateOne(
        { slug: crop.slug },
        {
          $setOnInsert: {
            ...crop,
            unit: "kg",
            isActive: true,
          },
        },
        { upsert: true }
      );

      if (result.upsertedCount > 0) {
        console.log(`Created: ${crop.name}`);
      } else {
        console.log(`Already exists: ${crop.name}`);
      }
    }

    console.log("\nCrop seeding completed successfully.");
    console.log(`Total crops in seed list: ${crops.length}`);
  } catch (error) {
    console.error("Crop seeding failed:", error);
    process.exitCode = 1;
  } finally {
    await (await import("mongoose")).default.disconnect();
  }
};

seedCrops();
