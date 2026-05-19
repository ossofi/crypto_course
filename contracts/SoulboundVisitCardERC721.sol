// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/*
    Soulbound Student Visit Card NFT
    - ERC721
    - Non-transferable (Soulbound)
    - Only owner can mint
*/

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

contract SoulboundVisitCardERC721 is ERC721, Ownable {

    uint256 private _tokenIds;

    // Prevent multiple cards per wallet
    mapping(address => bool) public hasMinted;

    // Optional student metadata on-chain
    struct StudentInfo {
        string studentName;
        string studentID;
        string course;
        string year;
    }

    mapping(uint256 => StudentInfo) public studentData;

    // Metadata URI storage
    mapping(uint256 => string) private _tokenURIs;

    constructor()
        ERC721("Soulbound Student Visit Card", "SSVC")
    {}

    /**
     * Mint exactly one soulbound NFT to a student
     */
    function mintVisitCard(
        address student,
        string memory metadataURI,
        string memory studentName,
        string memory studentID,
        string memory course,
        string memory year
    ) external onlyOwner {

        require(!hasMinted[student], "Student already owns a visit card");

        _tokenIds++;
        uint256 newTokenId = _tokenIds;

        _safeMint(student, newTokenId);

        _tokenURIs[newTokenId] = metadataURI;

        studentData[newTokenId] = StudentInfo(
            studentName,
            studentID,
            course,
            year
        );

        hasMinted[student] = true;
    }

    /**
     * Return token metadata URI
     */
    function tokenURI(uint256 tokenId)
        public
        view
        override
        returns (string memory)
    {
        require(ownerOf(tokenId) != address(0), "Token does not exist");
        return _tokenURIs[tokenId];
    }

    /**
     * Disable approvals
     */
    function approve(address, uint256) public pure override {
        revert("Soulbound: approvals disabled");
    }

    function setApprovalForAll(address, bool) public pure override {
        revert("Soulbound: approvals disabled");
    }

    /**
     * Block transfers (except minting)
     */
    function transferFrom(address, address, uint256) public pure override {
        revert("Soulbound: transfers disabled");
    }

    function safeTransferFrom(address, address, uint256) public pure override {
        revert("Soulbound: transfers disabled");
    }

    function safeTransferFrom(
        address,
        address,
        uint256,
        bytes memory
    ) public pure override {
        revert("Soulbound: transfers disabled");
    }
}