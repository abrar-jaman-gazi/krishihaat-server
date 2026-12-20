
import "dotenv/config";
import app from "./app.js";
import connectDB from "./config/db.js";

const PORT = Number(process.env.PORT) || 5001;

const startServer = async (): Promise<void> => {
  try {
    // Connect to MongoDB before starting Express
    await connectDB();

    const server = app.listen(PORT, () => {
      console.log("--------------------------------------");
      console.log("       KRISHIHAAT API SERVER");
      console.log("--------------------------------------");
      console.log(`Server running at: http://localhost:${PORT}`);
      console.log(`Health check: http://localhost:${PORT}/api/health`);
      console.log(`Environment: ${process.env.NODE_ENV || "development"}`);
      console.log("--------------------------------------");
    });

    process.on("SIGINT", () => {
      server.close(async () => {
        await import("mongoose").then(({ default: mongoose }) =>
          mongoose.disconnect()
        );

        console.log("Server and database disconnected.");
        process.exit(0);
      });
    });
  } catch (error) {
    console.error("Failed to start KrishiHaat server.");

    if (error instanceof Error) {
      console.error(error.message);
    }

    process.exit(1);
  }
};

startServer();
