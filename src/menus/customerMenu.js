
const prompt = require("prompt-sync")({ sigint: true });

const {
    createAccount,
    checkAccountBalance,
    depositAccount,
    withdrawAccount,
    transferFunds,
    getTransactionHistory
} = require("../services/accountService");

// Display the customer dashboard and handle banking operations.
async function customerMenu(customer) {
    console.log(`\nWelcome, ${customer.fullName}!`);

    // Keep the dashboard running until the customer logs out.
    while (true) {
        console.log("\n===== CUSTOMER DASHBOARD =====");
        console.log("1. Create Bank Account");
        console.log("2. Check Account Balance");
        console.log("3. Deposit Funds");
        console.log("4. Withdraw Funds");
        console.log("5. Transfer Funds");
        console.log("6. Transaction History");
        console.log("0. Logout");

        const choice = prompt("\nSelect an option: ").trim();

        if (choice === "1") {
            console.log("\n1. Savings Account");
            console.log("2. Current Account");

            const accountChoice = prompt("Select account type: ").trim();

            const accountTypes = {
                "1": "savings",
                "2": "current"
            };

            const accountType = accountTypes[accountChoice];

            if (!accountType) {
                console.log("\nInvalid account type.");
                continue;
            }

            try {
                const accountResult = await createAccount(
                    customer.id,
                    accountType
                );

                console.log(`\n${accountResult.message}`);

                if (accountResult.success) {
                    console.log(
                        "Account Number:",
                        accountResult.account.accountNumber
                    );
                }
            } catch (error) {
                console.log(`\nAccount creation failed: ${error.message}`);
            }

        } else if (choice === "2") {
            const accountNumber = prompt(
                "\nEnter your 10-digit account number: "
            ).trim();

            try {
                const balanceResult = await checkAccountBalance(
                    customer.id,
                    accountNumber
                );

                console.log(`\n${balanceResult.message}`);

                if (balanceResult.success) {
                    const account = balanceResult.account;

                    console.log("\n===== ACCOUNT DETAILS =====");
                    console.log("Account Number:", account.accountNumber);
                    console.log("Account Type:", account.accountType);
                    console.log(
                        `Available Balance: $${Number(account.balance).toFixed(2)}`
                    );
                    console.log("Account Status:", account.status);
                }
            } catch (error) {
                console.log(`\nBalance enquiry failed: ${error.message}`);
            }

        } else if (choice === "3") {
            console.log("\n===== CASH DEPOSIT =====");

            const accountNumber = prompt(
                "Enter your 10-digit account number: "
            ).trim();

            const amount = prompt(
                "Enter deposit amount (USD): $"
            ).trim();

            try {
                const depositResult = await depositAccount(
                    customer.id,
                    accountNumber,
                    amount
                );

                console.log(`\n${depositResult.message}`);

                if (depositResult.success) {
                    console.log(
                        `Amount Deposited: $${Number(depositResult.depositedAmount).toFixed(2)}`
                    );

                    console.log(
                        `New Balance: $${Number(depositResult.balance).toFixed(2)}`
                    );
                }
            } catch (error) {
                console.log(`\nDeposit failed: ${error.message}`);
            }

        } else if (choice === "4") {
            console.log("\n===== CASH WITHDRAWAL =====");

            const accountNumber = prompt(
                "Enter your 10-digit account number: "
            ).trim();

            const amount = prompt(
                "Enter withdrawal amount (USD): $"
            ).trim();

            try {
                const withdrawalResult = await withdrawAccount(
                    customer.id,
                    accountNumber,
                    amount
                );

                console.log(`\n${withdrawalResult.message}`);

                if (withdrawalResult.success) {
                    console.log(
                        `Account Number: ${withdrawalResult.accountNumber}`
                    );

                    console.log(
                        `Amount Withdrawn: $${Number(withdrawalResult.withdrawnAmount).toFixed(2)}`
                    );

                    console.log(
                        `Remaining Balance: $${Number(withdrawalResult.balance).toFixed(2)}`
                    );
                }
            } catch (error) {
                console.log(`\nWithdrawal failed: ${error.message}`);
            }

        } else if (choice === "5") {
            console.log("\n===== ACCOUNT TRANSFER =====");

            const senderAccountNumber = prompt(
                "Enter your account number: "
            ).trim();

            const recipientAccountNumber = prompt(
                "Enter recipient account number: "
            ).trim();

            const amount = prompt(
                "Enter transfer amount (USD): $"
            ).trim();

            try {
                const transferResult = await transferFunds(
                    customer.id,
                    senderAccountNumber,
                    recipientAccountNumber,
                    amount
                );

                console.log(`\n${transferResult.message}`);

                if (transferResult.success) {
                    console.log(`Transfer ID: ${transferResult.transferId}`);
                    console.log(`From Account: ${transferResult.senderAccountNumber}`);
                    console.log(`To Account: ${transferResult.recipientAccountNumber}`);

                    console.log(
                        `Amount Transferred: $${Number(transferResult.transferredAmount).toFixed(2)}`
                    );

                    console.log(
                        `Remaining Balance: $${Number(transferResult.senderBalance).toFixed(2)}`
                    );
                }
            } catch (error) {
                console.log(`\nTransfer failed: ${error.message}`);
            }

        } else if (choice === "6") {
            console.log("\n===== TRANSACTION HISTORY =====");

            const accountNumber = prompt(
                "Enter your 10-digit account number: "
            ).trim();

            try {
                const historyResult = await getTransactionHistory(
                    customer.id,
                    accountNumber
                );

                console.log(`\nAccount Number: ${historyResult.accountNumber}`);

                if (historyResult.transactions.length === 0) {
                    console.log("\nNo transactions found for this account.");
                    continue;
                }

                console.log("\n===== RECENT TRANSACTIONS =====");

                historyResult.transactions.forEach((transaction, index) => {
                    console.log(`\nTransaction ${index + 1}`);
                    console.log("------------------------------");
                    console.log(`Type: ${transaction.type}`);
                    console.log(
                        `Amount: $${Number(transaction.amount).toFixed(2)}`
                    );
                    console.log(
                        `Balance After: $${Number(transaction.balanceAfter).toFixed(2)}`
                    );
                    console.log(`Status: ${transaction.status}`);
                    console.log(
                        `Date: ${new Date(transaction.date).toLocaleString()}`
                    );

                    if (transaction.relatedAccountNumber) {
                        console.log(
                            `Related Account: ${transaction.relatedAccountNumber}`
                        );
                    }

                    if (transaction.transferId) {
                        console.log(`Transfer ID: ${transaction.transferId}`);
                    }
                });
            } catch (error) {
                console.log(
                    `\nTransaction history failed: ${error.message}`
                );
            }

        } else if (choice === "0") {
            console.log("\nYou have been logged out.");
            break;

        } else {
            console.log("\nInvalid option. Please try again.");
        }
    }
}

module.exports = { customerMenu };
