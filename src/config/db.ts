
import mongoose from "mongoose";

const connectDB = async (): Promise<void> => {
  try {
    const mongoURI = process.env.MONGODB_URI;

    if (!mongoURI) {
      throw new Error("MONGODB_URI is missing from environment variables");
    }

    const connection = await mongoose.connect(mongoURI);

    console.log("--------------------------------------");
    console.log("       MONGODB CONNECTION");
    console.log("--------------------------------------");
    console.log(`Database: ${connection.connection.name}`);
    console.log(`Host: ${connection.connection.host}`);
    console.log("MongoDB connected successfully!");
    console.log("--------------------------------------");
  } catch (error) {
    console.error("MongoDB connection failed:");

    if (error instanceof Error) {
      console.error(error.message);
    }

    throw error;
  }
};

export default connectDB;
