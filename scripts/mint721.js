import hre from "hardhat";

async function main() {

    const [owner] = await hre.ethers.getSigners();

    const contract = await hre.ethers.getContractAt(
        "SoulboundVisitCardERC721",
        "0x30351c7900bb469A323DAf9Dd323C3cD815ebF84"
    );

    const tx = await contract.mintVisitCard(
        owner.address,
        "https://ipfs.io/ipfs/your-metadata-link",

        "Sofi",
        "ST12345",
        "Blockchain Development",
        "2026"
    );

    await tx.wait();

    console.log("Soulbound NFT minted");
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});