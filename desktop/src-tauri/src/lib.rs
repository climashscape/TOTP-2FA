use totp_rs::{Algorithm, Secret, TOTP};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;

// Define Account struct
#[derive(Debug, Serialize, Deserialize, Clone)]
struct Account {
    name: String,
    secret: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct AccountWithCode {
    name: String,
    secret: String,
    code: String,
    period: u64,
}

// Helper to get config path
fn get_config_path() -> PathBuf {
    dirs::home_dir()
        .expect("Could not find home directory")
        .join(".totp-secrets.json")
}

// Helper to load secrets
fn load_secrets() -> HashMap<String, String> {
    let path = get_config_path();
    if !path.exists() {
        return HashMap::new();
    }
    
    match fs::read_to_string(path) {
        Ok(content) => serde_json::from_str(&content).unwrap_or_default(),
        Err(_) => HashMap::new(),
    }
}

// Helper to save secrets
fn save_secrets(secrets: &HashMap<String, String>) -> Result<(), String> {
    let path = get_config_path();
    let content = serde_json::to_string_pretty(secrets)
        .map_err(|e| format!("Failed to serialize secrets: {}", e))?;
    
    fs::write(path, content)
        .map_err(|e| format!("Failed to write secrets file: {}", e))?;
    Ok(())
}

#[tauri::command]
fn get_accounts() -> Result<Vec<AccountWithCode>, String> {
    let secrets = load_secrets();
    let mut accounts = Vec::new();
    
    for (name, secret) in secrets {
        // Generate code
        let secret_cleaned = secret.replace(" ", "").to_uppercase();
        let secret_bytes = Secret::Encoded(secret_cleaned.clone())
            .to_bytes()
            .map_err(|e| format!("Invalid secret for {}: {}", name, e))?;

        // Use new_unchecked to bypass length check (e.g. for 80-bit keys)
        let totp = TOTP::new_unchecked(
            Algorithm::SHA1,
            6,
            1,
            30,
            secret_bytes,
        );

        let code = totp.generate_current()
            .map_err(|e| format!("Failed to generate token for {}: {}", name, e))?;
        
        let period = 30 - (std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_secs() % 30);

        accounts.push(AccountWithCode {
            name,
            secret, // Send back original secret so user can see it or edit it (optional)
            code,
            period,
        });
    }
    
    // Sort by name
    accounts.sort_by(|a, b| a.name.cmp(&b.name));
    
    Ok(accounts)
}

#[tauri::command]
fn add_account(name: String, secret: String) -> Result<(), String> {
    let mut secrets = load_secrets();
    
    if secrets.contains_key(&name) {
        return Err(format!("Account '{}' already exists", name));
    }
    
    // Validate secret (Base32 check only)
    let secret_cleaned = secret.replace(" ", "").to_uppercase();
    let secret_bytes = Secret::Encoded(secret_cleaned)
        .to_bytes()
        .map_err(|e| format!("Invalid secret: {}", e))?;
        
    // Just to verify it works (use unchecked to allow short secrets)
    let totp = TOTP::new_unchecked(Algorithm::SHA1, 6, 1, 30, secret_bytes);
    
    // Try to generate a token to ensure it's valid
    totp.generate_current()
        .map_err(|e| format!("Failed to generate test token: {}", e))?;

    secrets.insert(name, secret);
    save_secrets(&secrets)?;
    
    Ok(())
}

#[tauri::command]
fn delete_account(name: String) -> Result<(), String> {
    let mut secrets = load_secrets();
    
    if !secrets.contains_key(&name) {
        return Err(format!("Account '{}' not found", name));
    }
    
    secrets.remove(&name);
    save_secrets(&secrets)?;
    
    Ok(())
}

// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

#[tauri::command]
fn generate_totp(secret: String) -> Result<String, String> {
    // Check if secret is empty
    if secret.trim().is_empty() {
        return Err("Secret cannot be empty".to_string());
    }

    // Parse the secret (assuming Base32 as is standard for TOTP)
    let secret_bytes = Secret::Encoded(secret)
        .to_bytes()
        .map_err(|e| format!("Invalid secret: {}", e))?;

    // Use unchecked to allow short secrets
    let totp = TOTP::new_unchecked(
        Algorithm::SHA1,
        6,
        1,
        30,
        secret_bytes,
    );

    let token = totp.generate_current()
        .map_err(|e| format!("Failed to generate token: {}", e))?;
        
    Ok(token)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            greet, 
            generate_totp, 
            get_accounts, 
            add_account, 
            delete_account
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
