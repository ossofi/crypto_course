import pkg from "hardhat";
const { ethers } = pkg;

async function main() {
  const address = "0x367FeD629C6329105D7FAd220CD9018e1Dc8d596";
  const MyTokenV2 = await ethers.getContractFactory("MyTokenV2");
  const contract = MyTokenV2.attach(address);
  console.log("Current version:", await contract.version());
}
main().catch(console.error);