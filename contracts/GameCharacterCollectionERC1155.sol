// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/*
    ERC1155 Game Character Collection
    - 10 character token IDs
    - Batch minting supported
    - Batch transfers supported
*/

import "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

contract GameCharacterCollectionERC1155 is ERC1155, Ownable {

    uint256 public constant CHARACTER_1 = 1;
    uint256 public constant CHARACTER_2 = 2;
    uint256 public constant CHARACTER_3 = 3;
    uint256 public constant CHARACTER_4 = 4;
    uint256 public constant CHARACTER_5 = 5;
    uint256 public constant CHARACTER_6 = 6;
    uint256 public constant CHARACTER_7 = 7;
    uint256 public constant CHARACTER_8 = 8;
    uint256 public constant CHARACTER_9 = 9;
    uint256 public constant CHARACTER_10 = 10;

    // Metadata URIs per token ID
    mapping(uint256 => string) private _tokenURIs;

    struct CharacterAttributes {
        string color;
        uint256 strength;
        uint256 speed;
        string rarity;
    }

    mapping(uint256 => CharacterAttributes) public characterAttributes;

    constructor()
        ERC1155("")
    {}

    /**
     * Set metadata and attributes for a character
     */
    function setCharacterData(
        uint256 tokenId,
        string memory metadataURI,
        string memory color,
        uint256 strength,
        uint256 speed,
        string memory rarity
    ) external onlyOwner {

        _tokenURIs[tokenId] = metadataURI;

        characterAttributes[tokenId] = CharacterAttributes(
            color,
            strength,
            speed,
            rarity
        );
    }

    /**
     * Mint single token
     */
    function mint(
        address to,
        uint256 tokenId,
        uint256 amount
    ) external onlyOwner {
        _mint(to, tokenId, amount, "");
    }

    /**
     * Batch mint multiple token IDs
     */
    function mintBatch(
        address to,
        uint256[] memory ids,
        uint256[] memory amounts
    ) external onlyOwner {
        _mintBatch(to, ids, amounts, "");
    }

    /**
     * Return metadata URI
     */
    function uri(uint256 tokenId)
        public
        view
        override
        returns (string memory)
    {
        return _tokenURIs[tokenId];
    }
}