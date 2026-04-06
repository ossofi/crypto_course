import { ethers } from "ethers";
import "dotenv/config";
import fs from "fs";

async function main() {
  const provider = new ethers.JsonRpcProvider(process.env.SEPOLIA_RPC_URL);
  const contractAddress = "0xdA75c596375b4Ec29Bb35170FD4b012B4DED7470";
  const artifact = JSON.parse(fs.readFileSync("./artifacts/contracts/Greeting.sol/Greeting.json", "utf8"));
  
  const contract = new ethers.Contract(contractAddress, artifact.abi, provider);
  const message = await contract.greet();
  
  console.log("Contract says:", message);
}
main();