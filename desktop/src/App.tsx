import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Plus, Trash2, Copy, ShieldCheck, X } from "lucide-react";
import "./App.css";

interface Account {
  name: String;
  secret: String;
  code: String;
  period: number;
}

function App() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [view, setView] = useState<"list" | "add">("list");
  const [newName, setNewName] = useState("");
  const [newSecret, setNewSecret] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState<String | null>(null);

  useEffect(() => {
    fetchAccounts();
    const interval = setInterval(fetchAccounts, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (copied) {
      const timer = setTimeout(() => setCopied(null), 2000);
      return () => clearTimeout(timer);
    }
  }, [copied]);

  async function fetchAccounts() {
    try {
      const result = await invoke<Account[]>("get_accounts");
      setAccounts(result);
    } catch (e) {
      console.error(e);
    }
  }

  async function handleAddAccount(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await invoke("add_account", { name: newName, secret: newSecret });
      setNewName("");
      setNewSecret("");
      setView("list");
      fetchAccounts();
    } catch (e) {
      setError(String(e));
    }
  }

  async function handleDelete(name: String) {
    if (!confirm(`Are you sure you want to delete ${name}?`)) return;
    try {
      await invoke("delete_account", { name });
      fetchAccounts();
    } catch (e) {
      alert(e);
    }
  }

  async function copyToClipboard(text: string, name: String) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(name);
    } catch (err) {
      console.error('Failed to copy: ', err);
    }
  }

  return (
    <div className="container">
      <header className="app-header">
        <div className="logo-section">
          <ShieldCheck className="app-logo" size={32} />
          <h1>TOTP Authenticator</h1>
        </div>
        {view === "list" && (
          <button onClick={() => setView("add")} className="btn-primary icon-btn">
            <Plus size={18} />
            <span>Add Account</span>
          </button>
        )}
        {view === "add" && (
          <button onClick={() => setView("list")} className="btn-secondary icon-btn">
            <X size={18} />
            <span>Cancel</span>
          </button>
        )}
      </header>

      <main>
        {view === "list" ? (
          <div className="account-grid">
            {accounts.length === 0 ? (
              <div className="empty-state">
                <ShieldCheck size={64} className="empty-icon" />
                <h2>No accounts yet</h2>
                <p>Secure your online accounts by adding 2FA tokens here.</p>
                <button onClick={() => setView("add")} className="btn-primary mt-4">
                  Add your first account
                </button>
              </div>
            ) : (
              accounts.map((acc) => (
                <div key={acc.name.toString()} className="account-card">
                  <div className="card-header">
                    <h3>{acc.name}</h3>
                    <button 
                      className="btn-icon delete" 
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(acc.name);
                      }}
                      title="Delete Account"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  
                  <div 
                    className="code-display-wrapper"
                    onClick={() => copyToClipboard(acc.code.toString(), acc.name)}
                    title="Click to Copy"
                  >
                    <div className="code-display">
                      {acc.code.toString().substring(0, 3)} {acc.code.toString().substring(3)}
                    </div>
                    {copied === acc.name && (
                      <div className="copied-badge">Copied!</div>
                    )}
                  </div>

                  <div className="timer-section">
                    <div className="timer-info">
                      <span className={`timer-text ${acc.period < 5 ? 'urgent' : ''}`}>
                        {acc.period}s
                      </span>
                      <Copy size={14} className="copy-icon-hint" />
                    </div>
                    <div className="timer-bar">
                      <div 
                        className="timer-fill" 
                        style={{ 
                          width: `${(acc.period / 30) * 100}%`,
                          backgroundColor: acc.period < 5 ? '#ff4d4f' : '#396cd8' 
                        }} 
                      />
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="add-form-wrapper">
            <div className="add-form-container">
              <div className="form-header">
                <h2>Add New Account</h2>
                <p>Enter the details provided by your service.</p>
              </div>
              <form onSubmit={handleAddAccount}>
                <div className="form-group">
                  <label>Account Name</label>
                  <input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. GitHub, Google, Amazon"
                    required
                    autoFocus
                  />
                </div>
                <div className="form-group">
                  <label>Secret Key</label>
                  <input
                    value={newSecret}
                    onChange={(e) => setNewSecret(e.target.value)}
                    placeholder="Base32 Key (e.g. JBSWY3DPEHPK3PXP)"
                    required
                    autoComplete="off"
                  />
                </div>
                {error && <div className="error-message">{error}</div>}
                <div className="form-actions">
                  <button type="submit" className="btn-primary full-width">
                    Save Account
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
