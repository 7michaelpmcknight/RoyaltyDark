import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface RoyaltyData {
  id: string;
  name: string;
  encryptedRoyalty: string;
  platform: string;
  chain: string;
  timestamp: number;
  creator: string;
  publicValue1: number;
  publicValue2: number;
  isVerified?: boolean;
  decryptedValue?: number;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [royaltyData, setRoyaltyData] = useState<RoyaltyData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingRoyalty, setCreatingRoyalty] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending" as const, 
    message: "" 
  });
  const [newRoyaltyData, setNewRoyaltyData] = useState({ 
    name: "", 
    royalty: "", 
    platform: "",
    chain: "" 
  });
  const [selectedRoyalty, setSelectedRoyalty] = useState<RoyaltyData | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterPlatform, setFilterPlatform] = useState("all");
  const [stats, setStats] = useState({
    totalRoyalties: 0,
    verifiedCount: 0,
    totalPlatforms: 0,
    recentTransactions: 0
  });
  const [userHistory, setUserHistory] = useState<any[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  const { status, initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting} = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  useEffect(() => {
    const initFhevmAfterConnection = async () => {
      if (!isConnected) return;
      if (isInitialized) return;
      try {
        await initialize();
      } catch (error) {
        console.error('FHEVM init error:', error);
      }
    };
    initFhevmAfterConnection();
  }, [isConnected, isInitialized, initialize]);

  useEffect(() => {
    const loadData = async () => {
      try {
        const contract = await getContractReadOnly();
        if (!contract) {
          setRoyaltyData([]);
          return;
        }
        const businessIds = await contract.getAllBusinessIds();
        const royaltyList: RoyaltyData[] = [];
        for (const businessId of businessIds) {
          try {
            const businessData = await contract.getBusinessData(businessId);
            royaltyList.push({
              id: businessId,
              name: businessData.name,
              encryptedRoyalty: businessId,
              platform: businessData.description || "Unknown",
              chain: "Ethereum",
              timestamp: Number(businessData.timestamp),
              creator: businessData.creator,
              publicValue1: Number(businessData.publicValue1) || 0,
              publicValue2: Number(businessData.publicValue2) || 0,
              isVerified: businessData.isVerified,
              decryptedValue: Number(businessData.decryptedValue) || 0
            });
          } catch (e) {
            console.error('Error loading data:', e);
          }
        }
        setRoyaltyData(royaltyList);
        calculateStats(royaltyList);
      } catch (e) {
        console.error('Failed to load data:', e);
        setRoyaltyData([]);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [isConnected]);

  const calculateStats = (data: RoyaltyData[]) => {
    const platforms = new Set(data.map(d => d.platform));
    const recent = data.filter(d => Date.now()/1000 - d.timestamp < 86400).length;
    setStats({
      totalRoyalties: data.length,
      verifiedCount: data.filter(d => d.isVerified).length,
      totalPlatforms: platforms.size,
      recentTransactions: recent
    });
  };

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) {
        setRoyaltyData([]);
        return;
      }
      const businessIds = await contract.getAllBusinessIds();
      const royaltyList: RoyaltyData[] = [];
      for (const businessId of businessIds) {
        try {
          const businessData = await contract.getBusinessData(businessId);
          royaltyList.push({
            id: businessId,
            name: businessData.name,
            encryptedRoyalty: businessId,
            platform: businessData.description || "Unknown",
            chain: "Ethereum",
            timestamp: Number(businessData.timestamp),
            creator: businessData.creator,
            publicValue1: Number(businessData.publicValue1) || 0,
            publicValue2: Number(businessData.publicValue2) || 0,
            isVerified: businessData.isVerified,
            decryptedValue: Number(businessData.decryptedValue) || 0
          });
        } catch (e) {
          console.error('Error loading data:', e);
        }
      }
      setRoyaltyData(royaltyList);
      calculateStats(royaltyList);
    } catch (e) {
      console.error('Failed to refresh data:', e);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const handleCreateClick = () => {
    if (!isConnected) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to create" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    setShowCreateModal(true);
  };

  const createRoyalty = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    setCreatingRoyalty(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Creating royalty with FHE..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("No contract");
      
      const royaltyValue = parseInt(newRoyaltyData.royalty) || 0;
      const businessId = `royalty-${Date.now()}`;
      
      const encryptedResult = await encrypt(await contract.getAddress(), address, royaltyValue);
      
      const tx = await contract.createBusinessData(
        businessId,
        newRoyaltyData.name,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        0,
        0,
        newRoyaltyData.platform
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Confirming transaction..." });
      await tx.wait();
      
      setUserHistory(prev => [{
        action: "Created Royalty",
        name: newRoyaltyData.name,
        platform: newRoyaltyData.platform,
        timestamp: Date.now()
      }, ...prev.slice(0, 9)]);
      
      setTransactionStatus({ visible: true, status: "success", message: "Royalty created!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      await loadData();
      setShowCreateModal(false);
      setNewRoyaltyData({ name: "", royalty: "", platform: "", chain: "" });
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected") 
        ? "Transaction rejected" 
        : "Creation failed";
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingRoyalty(false); 
    }
  };

  const handleDecryptClick = async (businessId: string) => {
    if (!isConnected) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to decrypt" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    return await decryptData(businessId);
  };

  const decryptData = async (businessId: string): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      
      const businessData = await contractRead.getBusinessData(businessId);
      if (businessData.isVerified) {
        const storedValue = Number(businessData.decryptedValue) || 0;
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        return storedValue;
      }
      
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      
      const encryptedValueHandle = await contractRead.getEncryptedValue(businessId);
      
      const result = await verifyDecryption(
        [encryptedValueHandle],
        await contractRead.getAddress(),
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(businessId, abiEncodedClearValues, decryptionProof)
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying..." });
      
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      
      setUserHistory(prev => [{
        action: "Decrypted Royalty",
        value: clearValue,
        timestamp: Date.now()
      }, ...prev.slice(0, 9)]);
      
      await loadData();
      
      setTransactionStatus({ visible: true, status: "success", message: "Data decrypted!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      return Number(clearValue);
      
    } catch (e: any) { 
      if (e.message?.includes("Data already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        await loadData();
        return null;
      }
      
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
  };

  const handleCheckAvailable = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) return;
      const available = await contract.isAvailable();
      if (available) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Contract is available" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const filteredData = royaltyData.filter(item => {
    const matchesSearch = item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         item.platform.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesPlatform = filterPlatform === "all" || item.platform === filterPlatform;
    return matchesSearch && matchesPlatform;
  });

  const platforms = Array.from(new Set(royaltyData.map(item => item.platform)));

  if (loading) return (
    <div className="loading-screen">
      <div className="fhe-spinner"></div>
      <p>Loading Royalty Tracker...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <h1>RoyaltyDark</h1>
          <p>FHE NFT Royalty Tracker</p>
        </div>
        <div className="header-actions">
          <button onClick={handleCheckAvailable} className="available-btn">
            Check Contract
          </button>
          <button onClick={() => setShowHistory(!showHistory)} className="history-btn">
            History
          </button>
          <button onClick={handleCreateClick} className="create-btn">
            + Add Royalty
          </button>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>

      <div className="dashboard-container">
        <div className="dashboard-sidebar">
          <div className="stats-panel">
            <h3>Statistics</h3>
            <div className="stat-item">
              <div className="stat-label">Total Royalties</div>
              <div className="stat-value">{stats.totalRoyalties}</div>
            </div>
            <div className="stat-item">
              <div className="stat-label">Verified Data</div>
              <div className="stat-value">{stats.verifiedCount}</div>
            </div>
            <div className="stat-item">
              <div className="stat-label">Platforms</div>
              <div className="stat-value">{stats.totalPlatforms}</div>
            </div>
            <div className="stat-item">
              <div className="stat-label">Recent (24h)</div>
              <div className="stat-value">{stats.recentTransactions}</div>
            </div>
          </div>

          <div className="search-panel">
            <h3>Search & Filter</h3>
            <input
              type="text"
              placeholder="Search royalties..."
              className="search-input"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <select 
              className="filter-select"
              value={filterPlatform}
              onChange={(e) => setFilterPlatform(e.target.value)}
            >
              <option value="all">All Platforms</option>
              {platforms.map(platform => (
                <option key={platform} value={platform}>{platform}</option>
              ))}
            </select>
          </div>

          {showHistory && userHistory.length > 0 && (
            <div className="history-panel">
              <h3>Recent Activity</h3>
              <div className="history-list">
                {userHistory.map((item, index) => (
                  <div key={index} className="history-item">
                    <div className="history-action">{item.action}</div>
                    {item.name && <div className="history-detail">{item.name}</div>}
                    {item.value && <div className="history-detail">Value: {item.value}</div>}
                    <div className="history-time">
                      {new Date(item.timestamp).toLocaleTimeString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="dashboard-main">
          <div className="dashboard-header">
            <h2>NFT Royalty Dashboard</h2>
            <button onClick={loadData} className="refresh-btn" disabled={isRefreshing}>
              {isRefreshing ? "Refreshing..." : "Refresh"}
            </button>
          </div>

          <div className="data-grid">
            {filteredData.length === 0 ? (
              <div className="no-data">
                <p>No royalty data found</p>
                <button onClick={handleCreateClick} className="create-btn">
                  Add First Royalty
                </button>
              </div>
            ) : filteredData.map((item, index) => (
              <div className="data-card" key={index}>
                <div className="card-header">
                  <h3>{item.name}</h3>
                  <span className={`status-badge ${item.isVerified ? 'verified' : 'pending'}`}>
                    {item.isVerified ? '✅ Verified' : '🔒 Encrypted'}
                  </span>
                </div>
                <div className="card-body">
                  <div className="info-row">
                    <span>Platform:</span>
                    <strong>{item.platform}</strong>
                  </div>
                  <div className="info-row">
                    <span>Chain:</span>
                    <strong>{item.chain}</strong>
                  </div>
                  <div className="info-row">
                    <span>Creator:</span>
                    <strong>{item.creator.substring(0, 6)}...{item.creator.substring(38)}</strong>
                  </div>
                  <div className="info-row">
                    <span>Time:</span>
                    <strong>{new Date(item.timestamp * 1000).toLocaleDateString()}</strong>
                  </div>
                  <div className="info-row">
                    <span>Royalty:</span>
                    <strong>
                      {item.isVerified && item.decryptedValue ? 
                        `${item.decryptedValue}` : 
                        "🔒 FHE Encrypted"}
                    </strong>
                  </div>
                </div>
                <div className="card-footer">
                  {!isConnected ? (
                    <button className="action-btn disabled" disabled>
                      Connect to Decrypt
                    </button>
                  ) : (
                    <button 
                      className={`action-btn ${item.isVerified ? 'verified' : ''}`}
                      onClick={() => handleDecryptClick(item.id)}
                      disabled={item.isVerified}
                    >
                      {item.isVerified ? '✅ Verified' : '🔓 Decrypt'}
                    </button>
                  )}
                  <button 
                    className="view-btn"
                    onClick={() => setSelectedRoyalty(item)}
                  >
                    Details
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {showCreateModal && (
        <div className="modal-overlay">
          <div className="create-modal">
            <div className="modal-header">
              <h2>Add Royalty Record</h2>
              <button onClick={() => setShowCreateModal(false)} className="close-btn">&times;</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>NFT Name *</label>
                <input 
                  type="text" 
                  value={newRoyaltyData.name}
                  onChange={(e) => setNewRoyaltyData({...newRoyaltyData, name: e.target.value})}
                  placeholder="Enter NFT name..."
                />
              </div>
              <div className="form-group">
                <label>Royalty Amount (Integer) *</label>
                <input 
                  type="number" 
                  value={newRoyaltyData.royalty}
                  onChange={(e) => setNewRoyaltyData({...newRoyaltyData, royalty: e.target.value})}
                  placeholder="Enter royalty amount..."
                  min="0"
                />
                <div className="hint">FHE Encrypted Integer</div>
              </div>
              <div className="form-group">
                <label>Platform *</label>
                <input 
                  type="text" 
                  value={newRoyaltyData.platform}
                  onChange={(e) => setNewRoyaltyData({...newRoyaltyData, platform: e.target.value})}
                  placeholder="Enter platform name..."
                />
              </div>
            </div>
            <div className="modal-footer">
              <button onClick={() => setShowCreateModal(false)} className="cancel-btn">Cancel</button>
              <button 
                onClick={createRoyalty} 
                disabled={creatingRoyalty || !newRoyaltyData.name || !newRoyaltyData.royalty || !newRoyaltyData.platform}
                className="submit-btn"
              >
                {creatingRoyalty ? "Creating..." : "Create"}
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedRoyalty && (
        <div className="modal-overlay">
          <div className="detail-modal">
            <div className="modal-header">
              <h2>Royalty Details</h2>
              <button onClick={() => setSelectedRoyalty(null)} className="close-btn">&times;</button>
            </div>
            <div className="modal-body">
              <div className="detail-grid">
                <div className="detail-item">
                  <span>NFT Name</span>
                  <strong>{selectedRoyalty.name}</strong>
                </div>
                <div className="detail-item">
                  <span>Platform</span>
                  <strong>{selectedRoyalty.platform}</strong>
                </div>
                <div className="detail-item">
                  <span>Chain</span>
                  <strong>{selectedRoyalty.chain}</strong>
                </div>
                <div className="detail-item">
                  <span>Creator</span>
                  <strong>{selectedRoyalty.creator}</strong>
                </div>
                <div className="detail-item">
                  <span>Timestamp</span>
                  <strong>{new Date(selectedRoyalty.timestamp * 1000).toLocaleString()}</strong>
                </div>
                <div className="detail-item">
                  <span>FHE Status</span>
                  <strong className={selectedRoyalty.isVerified ? 'verified' : 'encrypted'}>
                    {selectedRoyalty.isVerified ? '✅ Verified' : '🔒 Encrypted'}
                  </strong>
                </div>
                <div className="detail-item full-width">
                  <span>Royalty Amount</span>
                  <div className="royalty-value">
                    {selectedRoyalty.isVerified && selectedRoyalty.decryptedValue ? 
                      <span className="decrypted-value">{selectedRoyalty.decryptedValue}</span> :
                      <span className="encrypted-value">🔒 FHE Encrypted</span>
                    }
                  </div>
                </div>
              </div>
              
              {!selectedRoyalty.isVerified && (
                <div className="decrypt-section">
                  <button 
                    className="decrypt-btn"
                    onClick={() => handleDecryptClick(selectedRoyalty.id)}
                  >
                    🔓 Decrypt with FHE
                  </button>
                  <p className="hint">Decrypts the royalty amount using FHE and verifies on-chain</p>
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button onClick={() => setSelectedRoyalty(null)} className="close-btn">Close</button>
            </div>
          </div>
        </div>
      )}

      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className={`transaction-content ${transactionStatus.status}`}>
            <div className="transaction-icon">
              {transactionStatus.status === "pending" && "⏳"}
              {transactionStatus.status === "success" && "✅"}
              {transactionStatus.status === "error" && "❌"}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;