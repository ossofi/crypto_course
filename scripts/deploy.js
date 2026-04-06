import { ethers } from "ethers";
import "dotenv/config";
import fs from "fs";

async function main() {
  const provider = new ethers.JsonRpcProvider(process.env.SEPOLIA_RPC_URL);
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);

  console.log("Deploying with account:", wallet.address);

  const artifactPath = "./artifacts/contracts/Greeting.sol/Greeting.json";
  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));

  const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, wallet);
  
  console.log("Deploying Greeting...");
  const contract = await factory.deploy("Sofya");

  await contract.waitForDeployment();
  console.log(`SUCCESS! Contract at: ${await contract.getAddress()}`);
}

main().catch((error) => { console.error(error); });