
import "dotenv/config";
import connectDB from "./config/db.js";
import mongoose from "mongoose";

const PORT = Number(process.env.PORT) || 5001;

const startServer = async (): Promise<void> => {
  try {
    // Step 1: Connect to MongoDB
    await connectDB();

    // Step 2: Load Express after the database is ready
    const { default: app } = await import("./app.js");

    // Step 3: Start the API server
    const server = app.listen(PORT, () => {
      console.log("--------------------------------------");
      console.log("       KRISHIHAAT API SERVER");
      console.log("--------------------------------------");
      console.log(`Server running at: http://localhost:${PORT}`);
      console.log(`Health check: http://localhost:${PORT}/api/health`);
      console.log(`Environment: ${process.env.NODE_ENV || "development"}`);
      console.log("--------------------------------------");
    });

    // Graceful shutdown
    const shutdown = (signal: string): void => {
      console.log(`${signal} received. Shutting down...`);

      server.close(async () => {
        try {
          await mongoose.disconnect();
          console.log("Server and database disconnected.");
          process.exit(0);
        } catch (error) {
          console.error("Error during shutdown:", error);
          process.exit(1);
        }
      });
    };

    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("SIGTERM", () => shutdown("SIGTERM"));
  } catch (error) {
    console.error("Failed to start KrishiHaat server.");

    if (error instanceof Error) {
      console.error(error.message);
    }

    process.exit(1);
  }
};

startServer();
