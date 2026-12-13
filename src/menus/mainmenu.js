
const prompt = require("prompt-sync")({ sigint: true });

const {
    validateFullName,
    validateEmail,
    validatePhone,
    validatePassword,
    registerCustomer,
    loginCustomer
} = require("../services/customerService");

const { customerMenu } = require("./customerMenu");

// Keep asking until the customer provides valid information.
async function askUntilValid(question, validator, hideInput = false) {
    while (true) {
        const value = hideInput
            ? prompt.hide(question)
            : prompt(question).trim();

        const error = await validator(value);

        if (error) {
            console.log(`\nValidation error: ${error}\n`);
            continue;
        }

        return value;
    }
}

// Handle customer registration.
async function registrationFlow() {
    console.log("\n===== CUSTOMER REGISTRATION =====\n");

    try {
        const fullName = await askUntilValid(
            "Enter full name: ",
            validateFullName
        );

        const email = await askUntilValid(
            "Enter email address: ",
            validateEmail
        );

        const phone = await askUntilValid(
            "Enter phone number: ",
            validatePhone
        );

        // Hide the customer's password while typing.
        const password = await askUntilValid(
            "Enter password: ",
            validatePassword,
            true
        );

        const result = await registerCustomer({
            fullName,
            email,
            phone,
            password
        });

        console.log(`\n${result.message}`);

        if (result.success) {
            console.log("Customer ID:", result.customerId);
        }
    } catch (error) {
        console.log(`\nRegistration failed: ${error.message}`);
    }
}

// Handle customer login.
async function loginFlow() {
    console.log("\n===== CUSTOMER LOGIN =====\n");

    try {
        const email = prompt("Enter email address: ").trim();
        const password = prompt.hide("Enter password: ");

        const result = await loginCustomer(email, password);

        console.log(`\n${result.message}`);

        if (!result.success) {
            return;
        }

        // Open the dashboard after successful authentication.
        await customerMenu(result.customer);

    } catch (error) {
        console.log(`\nLogin failed: ${error.message}`);
    }
}

// Display the main application menu.
async function mainMenu() {
    while (true) {
        console.log("\n===== BANKING MANAGEMENT SYSTEM =====");
        console.log("1. Customer Registration");
        console.log("2. Customer Login");
        console.log("0. Exit");

        const choice = prompt("Select an option: ").trim();

        switch (choice) {
            case "1":
                await registrationFlow();
                break;

            case "2":
                await loginFlow();
                break;

            case "0":
                console.log("\nThank you for using our banking system.");
                return;

            default:
                console.log("\nInvalid option. Please select 1, 2, or 0.");
        }
    }
}

module.exports = { mainMenu };
