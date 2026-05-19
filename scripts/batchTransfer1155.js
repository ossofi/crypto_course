import hre from "hardhat";

async function main() {

    const [owner] = await hre.ethers.getSigners();

    const contract = await hre.ethers.getContractAt(
        "GameCharacterCollectionERC1155",
        "0xC9DcF6eF03111E5866e7d703FD1737D0a6C73112"
    );

    const ids = [1, 2];
    const amounts = [1, 1];

    const tx = await contract.safeBatchTransferFrom(
        owner.address,
        owner.address,
        ids,
        amounts,
        "0x"
    );

    await tx.wait();

    console.log("ERC1155 batch transfer successful");
}

main().catch(console.error);