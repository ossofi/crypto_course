import { ethers } from "ethers";
import "dotenv/config";
import fs from "fs";

async function main() {
  const provider = new ethers.JsonRpcProvider(process.env.SEPOLIA_RPC_URL);
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);

  const unlockTime = Math.round(Date.now() / 1000) + 60;
  const lockedAmount = ethers.parseEther("0.001");

  const artifact = JSON.parse(fs.readFileSync("./artifacts/contracts/Lock.sol/Lock.json", "utf8"));
  const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, wallet);
  
  console.log("Deploying Lock...");
  const contract = await factory.deploy(unlockTime, { value: lockedAmount });
  await contract.waitForDeployment();
  
  console.log("Lock Transaction Hash:", contract.deploymentTransaction().hash);
}
main();