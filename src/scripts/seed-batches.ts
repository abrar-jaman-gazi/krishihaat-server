import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import Crop from "../modules/crop/crop.model.js";
import User from "../modules/user/user.model.js";
import Batch from "../modules/batch/batch.model.js";

function daysFromNow(days: number): Date {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(10, 0, 0, 0);
  return date;
}

const batchData = [
  {
    operatorEmail: "rahim.farmer@krishihaat.com",
    cropSlug: "tomato",
    title: "Fresh Organic Tomatoes from Gazipur",
    description:
      "Fresh, locally grown tomatoes harvested with care. Ideal for daily cooking, salads, and family meals.",
    harvestDays: 5,
    totalKg: 200,
    availableKg: 200,
    soldKg: 0,
    minOrderKg: 5,
    pricePerKg: 45,
    status: "open",
    district: "Gazipur",
    location: "Kapasia, Gazipur",
  },
  {
    operatorEmail: "rahim.farmer@krishihaat.com",
    cropSlug: "potato",
    title: "Premium Fresh Potatoes",
    description:
      "Quality potatoes grown by local farmers. Carefully harvested and ready for your kitchen.",
    harvestDays: 7,
    totalKg: 300,
    availableKg: 300,
    soldKg: 0,
    minOrderKg: 10,
    pricePerKg: 35,
    status: "open",
    district: "Rangpur",
    location: "Mithapukur, Rangpur",
  },
  {
    operatorEmail: "rahim.farmer@krishihaat.com",
    cropSlug: "onion",
    title: "Local Fresh Red Onions",
    description:
      "Fresh red onions from local agricultural fields, suitable for everyday cooking.",
    harvestDays: 6,
    totalKg: 180,
    availableKg: 180,
    soldKg: 0,
    minOrderKg: 5,
    pricePerKg: 65,
    status: "open",
    district: "Faridpur",
    location: "Sadar, Faridpur",
  },
  {
    operatorEmail: "rahim.farmer@krishihaat.com",
    cropSlug: "mango",
    title: "Seasonal Sweet Mangoes",
    description:
      "Naturally ripened seasonal mangoes from a local orchard. Carefully collected for freshness.",
    harvestDays: 9,
    totalKg: 150,
    availableKg: 150,
    soldKg: 0,
    minOrderKg: 5,
    pricePerKg: 120,
    status: "open",
    district: "Rajshahi",
    location: "Bagha, Rajshahi",
  },
  {
    operatorEmail: "karim.farmer@krishihaat.com",
    cropSlug: "banana",
    title: "Fresh Farm Bananas",
    description:
      "Fresh bananas collected from our farm. A convenient and nutritious everyday fruit.",
    harvestDays: 4,
    totalKg: 120,
    availableKg: 120,
    soldKg: 0,
    minOrderKg: 5,
    pricePerKg: 55,
    status: "open",
    district: "Narayanganj",
    location: "Sonargaon, Narayanganj",
  },
  {
    operatorEmail: "karim.farmer@krishihaat.com",
    cropSlug: "rice",
    title: "Quality Local Rice",
    description:
      "Locally produced rice, carefully processed and prepared for household use.",
    harvestDays: 12,
    totalKg: 500,
    availableKg: 500,
    soldKg: 0,
    minOrderKg: 20,
    pricePerKg: 70,
    status: "open",
    district: "Dinajpur",
    location: "Birampur, Dinajpur",
  },
  {
    operatorEmail: "karim.farmer@krishihaat.com",
    cropSlug: "lentil",
    title: "Locally Produced Lentils",
    description:
      "Quality lentils from local farms, suitable for traditional Bangladeshi meals.",
    harvestDays: 14,
    totalKg: 100,
    availableKg: 0,
    soldKg: 100,
    minOrderKg: 5,
    pricePerKg: 110,
    status: "sold_out",
    district: "Pabna",
    location: "Ishwardi, Pabna",
  },
  {
    operatorEmail: "karim.farmer@krishihaat.com",
    cropSlug: "turmeric",
    title: "Fresh Farm Turmeric",
    description:
      "Freshly harvested turmeric from our farm, suitable for household cooking.",
    harvestDays: -3,
    totalKg: 80,
    availableKg: 25,
    soldKg: 55,
    minOrderKg: 5,
    pricePerKg: 95,
    status: "dispatched",
    district: "Bogura",
    location: "Shibganj, Bogura",
  },
  {
    operatorEmail: "rahim.farmer@krishihaat.com",
    cropSlug: "potato",
    title: "Premium Potatoes - Delivered Batch",
    description:
      "A completed harvest batch of quality locally grown potatoes.",
    harvestDays: -10,
    totalKg: 100,
    availableKg: 0,
    soldKg: 100,
    minOrderKg: 5,
    pricePerKg: 32,
    status: "delivered",
    district: "Munshiganj",
    location: "Sadar, Munshiganj",
  },
  {
    operatorEmail: "karim.farmer@krishihaat.com",
    cropSlug: "tomato",
    title: "Fresh Tomatoes - On the Way",
    description:
      "A harvest batch of fresh tomatoes currently being prepared for delivery.",
    harvestDays: -2,
    totalKg: 160,
    availableKg: 40,
    soldKg: 120,
    minOrderKg: 5,
    pricePerKg: 48,
    status: "dispatched",
    district: "Cumilla",
    location: "Burichang, Cumilla",
  },
];

async function seedBatches() {
  try {
    await connectDB();

    console.log("\nStarting batch seeding...\n");

    const operators = await User.find({
      email: {
        $in: [
          "rahim.farmer@krishihaat.com",
          "karim.farmer@krishihaat.com",
        ],
      },
      role: "operator",
      isVerified: true,
      status: "active",
    });

    const operatorMap = new Map(
      operators.map((operator) => [operator.email, operator])
    );

    const crops = await Crop.find({
      slug: { $in: [...new Set(batchData.map((batch) => batch.cropSlug))] },
      isActive: true,
    });

    const cropMap = new Map(crops.map((crop) => [crop.slug, crop]));

    for (const batch of batchData) {
      const operator = operatorMap.get(batch.operatorEmail);
      const crop = cropMap.get(batch.cropSlug);

      if (!operator) {
        throw new Error(
          `Verified operator not found: ${batch.operatorEmail}`
        );
      }

      if (!crop) {
        throw new Error(`Active crop not found: ${batch.cropSlug}`);
      }

      const record = {
        operatorId: operator._id,
        cropId: crop._id,
        title: batch.title,
        description: batch.description,
        harvestDate: daysFromNow(batch.harvestDays),
        totalKg: batch.totalKg,
        availableKg: batch.availableKg,
        soldKg: batch.soldKg,
        minOrderKg: batch.minOrderKg,
        pricePerKg: batch.pricePerKg,
        status: batch.status,
        district: batch.district,
        location: batch.location,
      };

      await Batch.updateOne(
        {
          operatorId: operator._id,
          title: batch.title,
        },
        { $set: record },
        { upsert: true, runValidators: true }
      );

      console.log(`Seeded: ${batch.title}`);
    }

    const total = await Batch.countDocuments();

    console.log("\n======================================");
    console.log("BATCH SEEDING COMPLETED");
    console.log("======================================");
    console.log(`Batches in seed list: ${batchData.length}`);
    console.log(`Total batches in database: ${total}`);
  } catch (error) {
    console.error("\nBatch seeding failed:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seedBatches();
