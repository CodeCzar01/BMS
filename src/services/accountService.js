
// Generate secure random account numbers.
const { randomInt } = require("node:crypto");
const { randomUUID } = require("node:crypto");

// Import MongoDB ObjectId and Decimal128.
const { ObjectId, Decimal128 } = require("mongodb");

// Access the connected database and MongoDB client.
const { getDB, getClient } = require("../config/db");

// Supported bank account types.
const ACCOUNT_TYPES = ["savings", "current"];

// Generate a unique 10-digit account number.
async function generateAccountNumber() {
    const accounts = getDB().collection("accounts");

    while (true) {
        const accountNumber = String(
            randomInt(1000000000, 9999999999)
        );

        const existingAccount = await accounts.findOne({
            accountNumber
        });

        if (!existingAccount) {
            return accountNumber;
        }
    }
}

// Create a bank account for an existing customer.

async function createAccount(customerId, accountType) {
    try {
        if (!ObjectId.isValid(customerId)) {
            return {
                success: false,
                message: "Invalid customer identification."
            };
        }

        const normalizedType = String(accountType || "")
            .trim()
            .toLowerCase();

        if (!ACCOUNT_TYPES.includes(normalizedType)) {
            return {
                success: false,
                message: "Choose either Savings or Current account."
            };
        }

        const db = getDB();
        const customers = db.collection("customers");
        const accounts = db.collection("accounts");

        // Confirm that the customer exists.
        const customer = await customers.findOne({
            _id: new ObjectId(customerId)
        });

        if (!customer) {
            return {
                success: false,
                message: "Customer account could not be found."
            };
        }

        // Generate a unique account number.
        const accountNumber = await generateAccountNumber();

        // Create the account with an exact USD decimal balance.
        const newAccount = {
            customerId: customer._id,
            accountNumber,
            accountType: normalizedType,
            balance: Decimal128.fromString("0.00"),
            currency: "USD",
            status: "active",
            createdAt: new Date(),
            updatedAt: new Date()
        };

        const result = await accounts.insertOne(newAccount);

        return {
            success: true,
            message: "Bank account created successfully.",
            account: {
                id: result.insertedId.toString(),
                accountNumber,
                accountType: normalizedType,
                balance: "0.00",
                currency: "USD",
                status: "active"
            }
        };

    } catch (error) {
        console.error("Account creation error:", error.message);

        return {
            success: false,
            message: "Account creation could not be completed."
        };
    }
}


// Retrieve an account balance after verifying ownership.
async function checkAccountBalance(customerId, accountNumber) {
    try {
        if (!ObjectId.isValid(customerId)) {
            return {
                success: false,
                message: "Invalid customer identification."
            };
        }

        if (
            typeof accountNumber !== "string" ||
            !/^\d{10}$/.test(accountNumber.trim())
        ) {
            return {
                success: false,
                message: "Enter a valid 10-digit account number."
            };
        }

        const accounts = getDB().collection("accounts");

        // Find the account belonging to this customer.
        const account = await accounts.findOne({
            accountNumber: accountNumber.trim(),
            customerId: new ObjectId(customerId)
        });

        if (!account) {
            return {
                success: false,
                message: "Account not found or you do not have access."
            };
        }

        // Convert the Decimal128 balance into a displayable string.
        const balance = account.balance
            ? account.balance.toString()
            : "0.00";

        return {
            success: true,
            message: "Account balance retrieved successfully.",
            account: {
                accountNumber: account.accountNumber,
                accountType: account.accountType,
                balance,
                currency: account.currency,
                status: account.status
            }
        };

    } catch (error) {
        console.error("Balance enquiry error:", error.message);

        return {
            success: false,
            message: "Unable to retrieve account balance."
        };
    }
}


// Deposit money into a customer's bank account.
async function depositAccount(customerId, accountNumber, amount) {
    let session;

    try {
        if (!ObjectId.isValid(customerId)) {
            return {
                success: false,
                message: "Invalid customer identification."
            };
        }

        if (
            typeof accountNumber !== "string" ||
            !/^\d{10}$/.test(accountNumber.trim())
        ) {
            return {
                success: false,
                message: "Enter a valid 10-digit account number."
            };
        }

        // Accept positive USD amounts with up to two decimal places.
        if (
            typeof amount !== "string" ||
            !/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(amount.trim())
        ) {
            return {
                success: false,
                message: "Enter a valid amount with up to two decimal places."
            };
        }

        // Split the entered amount into dollars and cents.
        const [dollars, cents = ""] = amount.trim().split(".");

        // Normalise the amount to exactly two decimal places.
        const normalizedAmount =
            `${dollars}.${cents.padEnd(2, "0")}`;

        // Use BigInt to validate the amount without floating-point arithmetic.
        const amountInCents =
            BigInt(dollars) * 100n +
            BigInt(cents.padEnd(2, "0"));

        if (
            amountInCents <= 0n ||
            amountInCents > BigInt(Number.MAX_SAFE_INTEGER)
        ) {
            return {
                success: false,
                message: "Deposit amount must be greater than zero and within the permitted limit."
            };
        }

        // Convert the normalised amount into MongoDB Decimal128.
        const depositAmount = Decimal128.fromString(normalizedAmount);

        const db = getDB();
        const accounts = db.collection("accounts");
        const transactions = db.collection("transactions");

        // Start a MongoDB database transaction.
        session = getClient().startSession();

        let outcome;

        await session.withTransaction(async () => {
            // Find an active account belonging to this customer.
            const account = await accounts.findOne(
                {
                    accountNumber: accountNumber.trim(),
                    customerId: new ObjectId(customerId),
                    status: "active"
                },
                { session }
            );

            if (!account) {
                outcome = {
                    success: false,
                    message: "Active account not found or access denied."
                };
                return;
            }

            // Ensure the account has a Decimal128 balance.
            if (!(account.balance instanceof Decimal128)) {
                throw new Error(
                    "Account balance is not stored as Decimal128. Check your database migration."
                );
            }

            // Increase the account balance atomically.
            const updateResult = await accounts.updateOne(
                {
                    _id: account._id,
                    status: "active"
                },
                {
                    $inc: { balance: depositAmount },
                    $set: { updatedAt: new Date() }
                },
                { session }
            );

            if (updateResult.modifiedCount !== 1) {
                throw new Error("Account balance could not be updated.");
            }

            // Retrieve the updated account balance.
            const updatedAccount = await accounts.findOne(
                { _id: account._id },
                { session }
            );

            // Record the deposit in the transaction history.
            await transactions.insertOne(
                {
                    customerId: new ObjectId(customerId),
                    accountId: account._id,
                    accountNumber: account.accountNumber,
                    type: "deposit",
                    amount: depositAmount,
                    balanceAfter: updatedAccount.balance,
                    currency: "USD",
                    status: "completed",
                    createdAt: new Date()
                },
                { session }
            );

            // Return the completed deposit details.
            outcome = {
                success: true,
                message: "Deposit completed successfully.",
                accountNumber: account.accountNumber,
                depositedAmount: depositAmount.toString(),
                balance: updatedAccount.balance.toString()
            };
        });

        return outcome;

    } catch (error) {
        console.error("Deposit error:", error.message);

        return {
            success: false,
            message: "Deposit could not be completed. Please try again."
        };

    } finally {
        // Always release the database session.
        if (session) {
            await session.endSession();
        }
    }
}



//Withdrawal Section

// Convert a USD decimal string into integer cents for accurate comparison.
function usdToCents(value) {
    const [dollars, cents = ""] = value.toString().split(".");
    return BigInt(dollars) * 100n + BigInt(cents.padEnd(2, "0"));
}

async function withdrawAccount(customerId, accountNumber, amount) {
    // Validate customer ID before using it in a database query.
    if (!ObjectId.isValid(customerId)) {
        throw new Error("Invalid customer ID.");
    }

    // Validate the account number.
    if (!/^\d{10}$/.test(accountNumber)) {
        throw new Error("Account number must contain exactly 10 digits.");
    }

    // Accept only positive USD amounts with up to two decimal places.
    if (
        typeof amount !== "string" ||
        !/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(amount.trim())
    ) {
        throw new Error("Enter a valid amount, e.g. 100 or 100.50.");
    }

    const [dollars, cents = ""] = amount.trim().split(".");
    const normalizedAmount = `${dollars}.${cents.padEnd(2, "0")}`;

    const withdrawalCents = usdToCents(normalizedAmount);

    if (withdrawalCents <= 0n) {
        throw new Error("Withdrawal amount must be greater than zero.");
    }

    const withdrawalAmount = Decimal128.fromString(normalizedAmount);

    const db = getDB();
    const client = getClient();
    const session = client.startSession();

    try {
        let withdrawalResult;

        // Update the account and record the transaction as one operation.
        await session.withTransaction(async () => {
            const account = await db.collection("accounts").findOne(
                {
                    accountNumber,
                    customerId: new ObjectId(customerId)
                },
                { session }
            );

            if (!account) {
                throw new Error("Account not found or does not belong to you.");
            }

            if (account.status !== "active") {
                throw new Error("This account is not active.");
            }

            // Ensure the account uses the expected Decimal128 balance format.
            if (!(account.balance instanceof Decimal128)) {
                throw new Error(
                    "Account balance is not stored as Decimal128. Check your database migration."
                );
            }

            // Compare integer cents to avoid JavaScript floating-point errors.
            const availableCents = usdToCents(account.balance.toString());

            if (withdrawalCents > availableCents) {
                throw new Error("Insufficient funds.");
            }

            // Subtract the withdrawal amount from the account balance.
            const negativeAmount = Decimal128.fromString(
                `-${normalizedAmount}`
            );

            const updatedAccount = await db.collection("accounts").findOneAndUpdate(
                {
                    _id: account._id,
                    status: "active"
                },
                {
                    $inc: { balance: negativeAmount },
                    $set: { updatedAt: new Date() }
                },
                {
                    returnDocument: "after",
                    session
                }
            );

            if (!updatedAccount) {
                throw new Error("Withdrawal could not be completed.");
            }

            // Save the transaction in the same database transaction.
            await db.collection("transactions").insertOne(
                {
                    customerId: new ObjectId(customerId),
                    accountId: account._id,
                    accountNumber: account.accountNumber,
                    type: "withdrawal",
                    amount: withdrawalAmount,
                    balanceAfter: updatedAccount.balance,
                    currency: "USD",
                    status: "completed",
                    createdAt: new Date()
                },
                { session }
            );

            withdrawalResult = {
                success: true,
                message: "Withdrawal completed successfully.",
                accountNumber: account.accountNumber,
                withdrawnAmount: withdrawalAmount.toString(),
                balance: updatedAccount.balance.toString()
            };
        });

        return withdrawalResult;
    } finally {
        await session.endSession();
    }
}


// Transfer-Funds Section 


// Transfer money between two bank accounts.
async function transferFunds(customerId, senderAccountNumber, recipientAccountNumber, amount) {
    // Validate customer ID.
    if (!ObjectId.isValid(customerId)) {
        throw new Error("Invalid customer ID.");
    }

    // Validate both account numbers.
    if (
        !/^\d{10}$/.test(senderAccountNumber) ||
        !/^\d{10}$/.test(recipientAccountNumber)
    ) {
        throw new Error("Both account numbers must contain exactly 10 digits.");
    }

    // A customer cannot transfer money to the same account.
    if (senderAccountNumber === recipientAccountNumber) {
        throw new Error("You cannot transfer money to the same account.");
    }

    // Validate the transfer amount.
    if (
        typeof amount !== "string" ||
        !/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(amount.trim())
    ) {
        throw new Error("Enter a valid amount, e.g. 100 or 100.50.");
    }

    const [dollars, cents = ""] = amount.trim().split(".");
    const normalizedAmount = `${dollars}.${cents.padEnd(2, "0")}`;

    const transferCents =
        BigInt(dollars) * 100n + BigInt(cents.padEnd(2, "0"));

    if (transferCents <= 0n) {
        throw new Error("Transfer amount must be greater than zero.");
    }

    const transferAmount = Decimal128.fromString(normalizedAmount);

    const db = getDB();
    const client = getClient();
    const session = client.startSession();

    // Shared identifier connects the sender and recipient transaction records.
    const transferId = randomUUID();

    try {
        let transferResult;

        await session.withTransaction(async () => {
            const accounts = db.collection("accounts");

            // Find the sender's account and verify ownership.
            const sender = await accounts.findOne(
                {
                    accountNumber: senderAccountNumber,
                    customerId: new ObjectId(customerId)
                },
                { session }
            );

            if (!sender) {
                throw new Error("Sender account not found or does not belong to you.");
            }

            // Find the recipient account.
            const recipient = await accounts.findOne(
                { accountNumber: recipientAccountNumber },
                { session }
            );

            if (!recipient) {
                throw new Error("Recipient account not found.");
            }

            // Both accounts must be active.
            if (sender.status !== "active" || recipient.status !== "active") {
                throw new Error("Both accounts must be active to complete a transfer.");
            }

            // Ensure both accounts use USD Decimal128 balances.
            if (
                !(sender.balance instanceof Decimal128) ||
                !(recipient.balance instanceof Decimal128)
            ) {
                throw new Error("Account balance format is invalid.");
            }

            if (sender.currency !== "USD" || recipient.currency !== "USD") {
                throw new Error("Both accounts must use USD.");
            }

            // Check available funds before attempting the deduction.
            const availableCents =
                BigInt(sender.balance.toString().split(".")[0]) * 100n +
                BigInt(
                    (sender.balance.toString().split(".")[1] || "").padEnd(2, "0")
                );

            if (transferCents > availableCents) {
                throw new Error("Insufficient funds.");
            }

            // Deduct money from the sender.
            // The balance condition provides an additional overdraft safeguard.
            const updatedSender = await accounts.findOneAndUpdate(
                {
                    _id: sender._id,
                    status: "active",
                    balance: { $gte: transferAmount }
                },
                {
                    $inc: {
                        balance: Decimal128.fromString(`-${normalizedAmount}`)
                    },
                    $set: { updatedAt: new Date() }
                },
                {
                    returnDocument: "after",
                    session
                }
            );

            if (!updatedSender) {
                throw new Error("Transfer failed: insufficient funds or account changed.");
            }

            // Credit the recipient.
            const updatedRecipient = await accounts.findOneAndUpdate(
                {
                    _id: recipient._id,
                    status: "active"
                },
                {
                    $inc: { balance: transferAmount },
                    $set: { updatedAt: new Date() }
                },
                {
                    returnDocument: "after",
                    session
                }
            );

            if (!updatedRecipient) {
                throw new Error("Could not credit the recipient account.");
            }

            // Record the sender's debit transaction.
            await db.collection("transactions").insertOne(
                {
                    transferId,
                    customerId: new ObjectId(customerId),
                    accountId: sender._id,
                    accountNumber: sender.accountNumber,
                    type: "transfer_out",
                    amount: transferAmount,
                    balanceAfter: updatedSender.balance,
                    relatedAccountNumber: recipient.accountNumber,
                    currency: "USD",
                    status: "completed",
                    createdAt: new Date()
                },
                { session }
            );

            // Record the recipient's credit transaction.
            await db.collection("transactions").insertOne(
                {
                    transferId,
                    customerId: recipient.customerId,
                    accountId: recipient._id,
                    accountNumber: recipient.accountNumber,
                    type: "transfer_in",
                    amount: transferAmount,
                    balanceAfter: updatedRecipient.balance,
                    relatedAccountNumber: sender.accountNumber,
                    currency: "USD",
                    status: "completed",
                    createdAt: new Date()
                },
                { session }
            );

            transferResult = {
                success: true,
                message: "Transfer completed successfully.",
                transferId,
                senderAccountNumber: sender.accountNumber,
                recipientAccountNumber: recipient.accountNumber,
                transferredAmount: transferAmount.toString(),
                senderBalance: updatedSender.balance.toString(),
                recipientBalance: updatedRecipient.balance.toString()
            };
        });

        return transferResult;
    } finally {
        await session.endSession();
    }
}

// Transaction History Section


// Retrieve the transaction history for a customer's account.
async function getTransactionHistory(customerId, accountNumber) {
    // Validate the customer ID.
    if (!ObjectId.isValid(customerId)) {
        throw new Error("Invalid customer ID.");
    }

    // Validate the account number.
    if (!/^\d{10}$/.test(accountNumber)) {
        throw new Error("Account number must contain exactly 10 digits.");
    }

    const db = getDB();

    // Verify that the account belongs to the logged-in customer.
    const account = await db.collection("accounts").findOne({
        accountNumber,
        customerId: new ObjectId(customerId)
    });

    if (!account) {
        throw new Error("Account not found or does not belong to you.");
    }

    // Retrieve the latest 20 transactions for this account.
    const transactions = await db.collection("transactions")
        .find({
            accountId: account._id
        })
        .sort({ createdAt: -1 })
        .limit(20)
        .toArray();

    // Convert MongoDB Decimal128 values into readable strings.
    const formattedTransactions = transactions.map(transaction => ({
        transactionId: transaction._id.toString(),
        transferId: transaction.transferId || null,
        type: transaction.type,
        amount: transaction.amount
            ? transaction.amount.toString()
            : "0.00",
        balanceAfter: transaction.balanceAfter
            ? transaction.balanceAfter.toString()
            : "0.00",
        relatedAccountNumber: transaction.relatedAccountNumber || null,
        status: transaction.status,
        date: transaction.createdAt
    }));

    return {
        success: true,
        accountNumber: account.accountNumber,
        transactions: formattedTransactions
    };
}


// Export account service functions.
module.exports = {
    createAccount,
    checkAccountBalance,
    depositAccount,
    withdrawAccount,
    transferFunds,
    getTransactionHistory
};
