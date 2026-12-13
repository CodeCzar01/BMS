
// Configure Node.js to use reliable DNS servers.
// This helps resolve MongoDB Atlas SRV connection records.
require("node:dns").setServers(["1.1.1.1", "8.8.8.8"]);

const { MongoClient } = require("mongodb");

const path = require("path");

// Load environment variables from the project root.
require("dotenv").config({
    path: path.resolve(__dirname, "../../.env")
});

// Get the MongoDB connection URI from the .env file.
const uri = process.env.MONGODB_URI;

// Stop immediately if the connection URI is missing.
if (!uri) {
    throw new Error("MONGODB_URI is missing. Check your .env file.");
}

// Create the MongoDB client.
const client = new MongoClient(uri);

// Declare a variable to store our database.
let db;

// Connect to MongoDB Atlas.
async function connectDB() {
    try {
        // Establish the connection.
        await client.connect();
        db = client.db("banking_management");

        // Enforce unique customer email addresses at database level.
        await db.collection("customers").createIndex(
            { email: 1 },
            { unique: true }
        );

        // Ensure every bank account has a unique account number.
        await db.collection("accounts").createIndex(
            { accountNumber: 1 },
            { unique: true }
        );

        // Improve searches for accounts belonging to a customer.
        await db.collection("accounts").createIndex(
            { customerId: 1 }
        );

        console.log("================================");
        console.log("Connected to MongoDB Atlas!");
        console.log("Database:", db.databaseName);
        console.log("================================");

        // Return the database connection.
        return db;

    } catch (error) {
        console.error("Database connection failed:");
        console.error(error.message);

        // Stop the application if the database connection fails.
        process.exit(1);
    }
}

// Allow other files to access the database.
function getDB() {
    if (!db) {
        throw new Error("Database is not connected.");
    }

    return db;
}

// Provide access to the MongoDB client for database transactions.
function getClient() {
    return client;
}

// Export the functions for use in other files.
module.exports = { connectDB, getDB, getClient };
