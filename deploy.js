import pkg from "hardhat";
const { ethers } = pkg;

async function main() {
  const [deployer, owner2, owner3] = await ethers.getSigners();

  console.log("Deploying MultiSigWallet with deployer:", deployer.address);
  console.log("Account balance:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)), "ETH\n");

  const owners = [deployer.address, owner2.address, owner3.address];
  const requiredConfirmations = 2; // 2-of-3

  const MultiSigWallet = await ethers.getContractFactory("MultiSigWallet");
  const wallet = await MultiSigWallet.deploy(owners, requiredConfirmations);
  await wallet.waitForDeployment();

  const address = await wallet.getAddress();
  console.log("✅ MultiSigWallet deployed to:", address);
  console.log("   Owners:", owners);
  console.log("   Required confirmations:", requiredConfirmations);
  console.log("\n--- Interaction Example ---");

  // Fund the wallet
  const fundTx = await deployer.sendTransaction({
    to: address,
    value: ethers.parseEther("0.1"),
  });
  await fundTx.wait();
  console.log("Funded wallet with 0.1 ETH. Balance:", ethers.formatEther(await wallet.getBalance()), "ETH");

  // Submit a transaction
  const recipient = ethers.Wallet.createRandom().address;
  const submitTx = await wallet.connect(deployer).submitTransaction(
    recipient,
    ethers.parseEther("0.05"),
    "0x"
  );
  await submitTx.wait();
  console.log("Submitted tx[0]: send 0.05 ETH to", recipient);

  // Confirm by owner1
  await (await wallet.connect(deployer).confirmTransaction(0)).wait();
  console.log("owner1 confirmed tx[0]");

  // Confirm by owner2 (reaches threshold)
  await (await wallet.connect(owner2).confirmTransaction(0)).wait();
  console.log("owner2 confirmed tx[0] — threshold reached!");

  // Execute
  await (await wallet.connect(deployer).executeTransaction(0)).wait();
  console.log("tx[0] executed ✅");
  console.log("Wallet balance after:", ethers.formatEther(await wallet.getBalance()), "ETH");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
