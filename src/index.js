const { connectDB } = require("./config/db");
const { mainMenu } = require("./menus/mainmenu");

// Connect to MongoDB before starting the application.
async function startApp() {
    try {
        await connectDB();
        await mainMenu();
    } catch (error) {
        console.error("\nApplication error:", error.message);
    }
}

// Start the application.
startApp();
