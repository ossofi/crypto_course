import hre from "hardhat";

async function main() {

    const [owner] = await hre.ethers.getSigners();

    console.log("Deploying with:", owner.address);

    // ERC721 Soulbound
    const Soulbound = await hre.ethers.getContractFactory(
        "SoulboundVisitCardERC721"
    );

    const soulbound = await Soulbound.deploy()
    await soulbound.waitForDeployment();

    console.log(
        "Soulbound ERC721 deployed to:",
        await soulbound.getAddress()
    );

    // ERC1155 Game Collection
    const GameCollection = await hre.ethers.getContractFactory(
        "GameCharacterCollectionERC1155"
    );

    const gameCollection = await GameCollection.deploy();
    await gameCollection.waitForDeployment();

    console.log(
        "Game ERC1155 deployed to:",
        await gameCollection.getAddress()
    );
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});