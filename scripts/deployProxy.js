import pkg from "hardhat";
const { ethers, upgrades } = pkg;

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying contracts with the account:", deployer.address);

  // 1. deploying V1
  console.log("Deploying MyTokenV1...");
  const MyTokenV1 = await ethers.getContractFactory("MyTokenV1");
  const proxy = await upgrades.deployProxy(MyTokenV1, [ethers.parseEther("1000")], {
    initializer: "initialize",
    kind: "uups",
  });
  await proxy.waitForDeployment();
  const proxyAddress = await proxy.getAddress();
  console.log("Proxy deployed to:", proxyAddress);

  // 2. deploying V2 (upgrade)
  console.log("Upgrading to MyTokenV2...");
  const MyTokenV2 = await ethers.getContractFactory("MyTokenV2");
  await upgrades.upgradeProxy(proxyAddress, MyTokenV2);
  console.log("Successfully upgraded to V2");

  // version check
  const myTokenV2 = MyTokenV2.attach(proxyAddress);
  console.log("Current version:", await myTokenV2.version());
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });