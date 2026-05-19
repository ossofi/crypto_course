import hre from "hardhat";

async function main() {

    const [owner] = await hre.ethers.getSigners();

    const contract = await hre.ethers.getContractAt(
        "GameCharacterCollectionERC1155",
        "0xC9DcF6eF03111E5866e7d703FD1737D0a6C73112"
    );

    const ids = [1,2,3,4,5,6,7,8,9,10];

    const amounts = [1,1,1,1,1,1,1,1,1,1];

    const tx = await contract.mintBatch(
        owner.address,
        ids,
        amounts
    );

    await tx.wait();

    console.log("ERC1155 batch minted");
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});