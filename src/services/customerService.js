
// // Import bcryptjs to securely hash customer passwords.
// const bcrypt = require("bcryptjs");

// // Import getDB to access our connected MongoDB database.
// const { getDB } = require("../config/db");

// // This function registers a new customer.
// // It receives the customer's details as an object.
// async function registerCustomer(customerData) {
//     try {
//         // Get the customers collection from MongoDB.
//         const customers = getDB().collection("customers");

//         // Extract the customer's information.
//         let { fullName, email, phone, password } = customerData;

//         // Remove unnecessary spaces from the customer's details.
//         fullName = fullName.trim();
//         email = email.trim().toLowerCase();
//         phone = phone.trim();

//         // Check that no required field is empty.
//         if (!fullName || !email || !phone || !password) {
//             return {
//                 success: false,
//                 message: "All fields are required."
//             };
//         }

//         // Check whether the email has a valid basic format.
//         const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

//         if (!emailPattern.test(email)) {
//             return {
//                 success: false,
//                 message: "Please enter a valid email address."
//             };
//         }

//         // Require passwords to contain at least 8 characters.
//         if (password.length < 8) {
//             return {
//                 success: false,
//                 message: "Password must contain at least 8 characters."
//             };
//         }

//         // Check whether a customer with this email already exists.
//         const existingCustomer = await customers.findOne({ email });

//         if (existingCustomer) {
//             return {
//                 success: false,
//                 message: "This email is already registered."
//             };
//         }

//         // Hash the password before saving it.
//         // The number 12 controls the bcrypt hashing cost.
//         const hashedPassword = await bcrypt.hash(password, 12);

//         // Prepare the customer information for MongoDB.
//         const newCustomer = {
//             fullName,
//             email,
//             phone,
//             password: hashedPassword,
//             createdAt: new Date()
//         };

//         // Insert the new customer into the database.
//         const result = await customers.insertOne(newCustomer);

//         // Return a successful registration response.
//         return {
//             success: true,
//             message: "Customer registered successfully!",
//             customerId: result.insertedId
//         };

//     } catch (error) {
//         // MongoDB error code 11000 means a unique field already exists.
//         if (error.code === 11000) {
//             return {
//                 success: false,
//                 message: "This email is already registered."
//             };
//         }

//         // Display unexpected errors in the terminal.
//         console.error("Registration error:", error.message);

//         return {
//             success: false,
//             message: "Registration failed. Please try again."
//         };
//     }
// }

// // Make the registration function available to other files.
// module.exports = { registerCustomer };



// Password hashing library.
const bcrypt = require("bcryptjs");

// Access to the connected MongoDB database.
const { getDB } = require("../config/db");

// Password hashing cost factor.
const SALT_ROUNDS = 12;

// Minimum password length.
const MIN_PASSWORD_LENGTH = 8;


// Validate the customer's full name.
function validateFullName(value) {
    const name = value.trim().replace(/\s+/g, " ");

    if (!name) return "Full name is required.";
    if (name.length < 2 || name.length > 100) {
        return "Full name must contain between 2 and 100 characters.";
    }

    // Allow Unicode letters, spaces, apostrophes, hyphens and periods.
    if (!/^[\p{L}\p{M}][\p{L}\p{M}\s'.-]*$/u.test(name)) {
        return "Full name contains invalid characters.";
    }

    return null;
}


// Validate email format and check whether it is already registered.
async function validateEmail(value) {
    const email = value.trim().toLowerCase();

    if (!email) return "Email address is required.";

    // Basic email format validation.
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return "Enter a valid email address.";
    }

    // Check the customers collection for an existing email.
    const existingCustomer = await getDB()
        .collection("customers")
        .findOne({ email });

    if (existingCustomer) {
        return "This email is already registered.";
    }

    return null;
}


// Validate the customer's phone number.
function validatePhone(value) {
    const phone = value.trim();

    if (!phone) return "Phone number is required.";

    // Count digits only, allowing spaces and common phone separators.
    const digits = phone.replace(/\D/g, "");

    if (digits.length < 7 || digits.length > 15) {
        return "Enter a valid phone number containing 7 to 15 digits.";
    }

    return null;
}


// Validate the customer's password.
function validatePassword(value) {
    if (!value) return "Password is required.";

    if (value.length < MIN_PASSWORD_LENGTH) {
        return `Password must contain at least ${MIN_PASSWORD_LENGTH} characters.`;
    }

    if (value.length > 72) {
        return "Password must not exceed 72 characters.";
    }

    return null;
}


// Register a customer after validating all submitted information.
async function registerCustomer(customerData) {
    try {
        const customers = getDB().collection("customers");

        // Normalise customer information before storing it.
        const fullName = customerData.fullName.trim().replace(/\s+/g, " ");
        const email = customerData.email.trim().toLowerCase();
        const phone = customerData.phone.trim();
        const password = customerData.password;

        // Run all validation rules again at the service boundary.
        const validationErrors = {
            fullName: validateFullName(fullName),
            email: await validateEmail(email),
            phone: validatePhone(phone),
            password: validatePassword(password)
        };

        // Remove fields that passed validation.
        const errors = Object.fromEntries(
            Object.entries(validationErrors).filter(([, error]) => error)
        );

        if (Object.keys(errors).length > 0) {
            return {
                success: false,
                message: "Customer information is invalid.",
                errors
            };
        }

        // Hash the password. Never store the original password.
        const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

        // Build the customer document.
        const newCustomer = {
            fullName,
            email,
            phone,
            password: hashedPassword,
            createdAt: new Date(),
            // updatedAt: new Date()
        };

        // Save the customer in MongoDB.
        const result = await customers.insertOne(newCustomer);

        return {
            success: true,
            message: "Customer registered successfully.",
            customerId: result.insertedId
        };

    } catch (error) {
        // MongoDB error 11000 indicates a duplicate unique-index value.
        if (error.code === 11000) {
            return {
                success: false,
                message: "This email is already registered."
            };
        }

        // Log unexpected errors for debugging.
        console.error("Customer registration error:", error.message);

        return {
            success: false,
            message: "Registration could not be completed."
        };
    }
}



//============ Authentication Function =================

// Authenticate a customer using their email and password.
async function loginCustomer(email, password) {
    try {
        // Reject invalid input before querying the database.
        if (
            typeof email !== "string" ||
            typeof password !== "string" ||
            !email.trim() ||
            !password
        ) {
            return {
                success: false,
                message: "Invalid email or password."
            };
        }

        // Standardise the email address.
        const normalizedEmail = email.trim().toLowerCase();

        // Find the customer by email.
        const customer = await getDB()
            .collection("customers")
            .findOne({ email: normalizedEmail });

        // Use the same response whether the email or password is wrong.
        if (!customer) {
            return {
                success: false,
                message: "Invalid email or password."
            };
        }

        // Compare the entered password with the stored bcrypt hash.
        const passwordMatches = await bcrypt.compare(
            password,
            customer.password
        );

        if (!passwordMatches) {
            return {
                success: false,
                message: "Invalid email or password."
            };
        }

        // Return only the customer details needed by the application.
        return {
            success: true,
            message: "Login successful.",
            customer: {
                id: customer._id.toString(),
                fullName: customer.fullName,
                email: customer.email,
                phone: customer.phone
            }
        };

    } catch (error) {
        console.error("Customer login error:", error.message);

        return {
            success: false,
            message: "Login could not be completed. Please try again."
        };
    }
}


// Export the functions needed by other application files.
module.exports = {
    validateFullName,
    validateEmail,
    validatePhone,
    validatePassword,
    registerCustomer,
    loginCustomer
};
