pragma solidity ^08.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract RoyaltyTracker is ZamaEthereumConfig {
    
    struct RoyaltyData {
        string nftId;                    
        euint32 encryptedRoyalty;        
        uint256 publicSaleCount;          
        uint256 publicRoyaltyRate;          
        string platform;            
        address creator;               
        uint256 lastUpdated;             
        uint32 decryptedRoyalty; 
        bool isVerified; 
    }
    

    mapping(string => RoyaltyData) public royaltyData;
    
    string[] public nftIds;
    
    event RoyaltyDataCreated(string indexed nftId, address indexed creator);
    event DecryptionVerified(string indexed nftId, uint32 decryptedRoyalty);
    
    constructor() ZamaEthereumConfig() {
    }
    
    function createRoyaltyData(
        string calldata nftId,
        string calldata platform,
        externalEuint32 encryptedRoyalty,
        bytes calldata inputProof,
        uint256 publicSaleCount,
        uint256 publicRoyaltyRate,
        string calldata description
    ) external {
        require(bytes(royaltyData[nftId].nftId).length == 0, "Royalty data already exists");
        
        require(FHE.isInitialized(FHE.fromExternal(encryptedRoyalty, inputProof)), "Invalid encrypted input");
        
        royaltyData[nftId] = RoyaltyData({
            nftId: nftId,
            encryptedRoyalty: FHE.fromExternal(encryptedRoyalty, inputProof),
            publicSaleCount: publicSaleCount,
            publicRoyaltyRate: publicRoyaltyRate,
            platform: platform,
            creator: msg.sender,
            lastUpdated: block.timestamp,
            decryptedRoyalty: 0,
            isVerified: false
        });
        
        FHE.allowThis(royaltyData[nftId].encryptedRoyalty);
        
        FHE.makePubliclyDecryptable(royaltyData[nftId].encryptedRoyalty);
        
        nftIds.push(nftId);
        
        emit RoyaltyDataCreated(nftId, msg.sender);
    }
    
    function verifyDecryption(
        string calldata nftId, 
        bytes memory abiEncodedClearValue,
        bytes memory decryptionProof
    ) external {
        require(bytes(royaltyData[nftId].nftId).length > 0, "Royalty data does not exist");
        require(!royaltyData[nftId].isVerified, "Data already verified");
        
        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(royaltyData[nftId].encryptedRoyalty);
        
        FHE.checkSignatures(cts, abiEncodedClearValue, decryptionProof);
        
        uint32 decodedValue = abi.decode(abiEncodedClearValue, (uint32));
        
        royaltyData[nftId].decryptedRoyalty = decodedValue;
        royaltyData[nftId].isVerified = true;
        
        emit DecryptionVerified(nftId, decodedValue);
    }
    
    function getEncryptedRoyalty(string calldata nftId) external view returns (euint32) {
        require(bytes(royaltyData[nftId].nftId).length > 0, "Royalty data does not exist");
        return royaltyData[nftId].encryptedRoyalty;
    }
    
    function getRoyaltyData(string calldata nftId) external view returns (
        string memory platform,
        uint256 publicSaleCount,
        uint256 publicRoyaltyRate,
        string memory description,
        address creator,
        uint256 lastUpdated,
        bool isVerified,
        uint32 decryptedRoyalty
    ) {
        require(bytes(royaltyData[nftId].nftId).length > 0, "Royalty data does not exist");
        RoyaltyData storage data = royaltyData[nftId];
        
        return (
            data.platform,
            data.publicSaleCount,
            data.publicRoyaltyRate,
            data.platform,
            data.creator,
            data.lastUpdated,
            data.isVerified,
            data.decryptedRoyalty
        );
    }
    
    function getAllNftIds() external view returns (string[] memory) {
        return nftIds;
    }
    
    function isAvailable() public pure returns (bool) {
        return true;
    }
}